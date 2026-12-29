from __future__ import annotations
import json, os, secrets, time
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Depends, Header, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from .core import ACTIONS,SUSPICIOUS,connect,load_database,audit,retrieve,deterministic_plan,model_summary,render_proposal

class Document(BaseModel):
    title:str=Field(min_length=3,max_length=160)
    body:str=Field(min_length=20,max_length=12000)
class Incident(BaseModel):
    title:str=Field(min_length=3,max_length=160)
    symptoms:str=Field(min_length=5,max_length=4000)
    service:str=Field(min_length=2,max_length=80)
class Decision(BaseModel):
    accept:bool

DEMO_IDENTITIES={"northstar-analyst-demo":("northstar","alex","analyst"),"northstar-approver-demo":("northstar","morgan","approver"),"cedar-analyst-demo":("cedar","sky","analyst"),"cedar-approver-demo":("cedar","riley","approver")}

def create_app(path:str|Path|None=None, identities:dict|None=None) -> FastAPI:
    path=Path(path or os.environ.get("OPSPILOT_DB","./var/opspilot.sqlite"))
    raw=os.environ.get("OPSPILOT_TOKENS")
    identities=identities if identities is not None else (json.loads(raw) if raw else DEMO_IDENTITIES)
    @asynccontextmanager
    async def lifespan(_):
        load_database(path)
        yield
    app=FastAPI(title="OpsPilot",version="0.1.0",lifespan=lifespan,docs_url=None,redoc_url=None)
    @app.middleware("http")
    async def response_headers(request,call_next):
        response=await call_next(request)
        response.headers["Content-Security-Policy"]="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
        response.headers["X-Content-Type-Options"]="nosniff"
        response.headers["Referrer-Policy"]="no-referrer"
        response.headers["Cache-Control"]="no-store"
        return response
    def authorize(authorization:str=Header(default="")):
        if not authorization.startswith("Bearer "): raise HTTPException(401,"Bearer token required")
        token=authorization[7:]
        for candidate,identity in identities.items():
            if secrets.compare_digest(candidate.encode(),token.encode()): return tuple(identity)
        raise HTTPException(401,"Unknown identity")
    def approver(user=Depends(authorize)):
        if user[2]!="approver": raise HTTPException(403,"Approver role required")
        return user
    def scoped(db,table,id,tenant):
        row=db.execute(f"SELECT * FROM {table} WHERE tenant=? AND id=?",(tenant,id)).fetchone()
        if not row:raise HTTPException(404,"Not found")
        return row
    @app.get("/health")
    def health():return {"status":"ready","sandbox":True}
    @app.get("/api/me")
    def me(user=Depends(authorize)):
        tenant,actor,role=user
        with connect(path) as db:
            name=db.execute("SELECT name FROM tenants WHERE id=?",(tenant,)).fetchone()
            if not name:raise HTTPException(403,"Unknown tenant")
        return {"tenant":tenant,"tenant_name":name["name"],"actor":actor,"role":role,"demo_identities":identities is DEMO_IDENTITIES}
    @app.get("/api/incidents")
    def incidents(user=Depends(authorize)):
        with connect(path) as db:return [dict(r) for r in db.execute("SELECT * FROM incidents WHERE tenant=? ORDER BY id DESC",(user[0],))]
    @app.post("/api/incidents",status_code=201)
    def create_incident(body:Incident,user=Depends(authorize)):
        tenant,actor,_=user
        with connect(path) as db:
            id=db.execute("INSERT INTO incidents(tenant,title,symptoms,service,created) VALUES(?,?,?,?,?)",(tenant,body.title,body.symptoms,body.service,time.time())).lastrowid
            audit(db,tenant,actor,"incident.created",f"incident:{id}",{"service":body.service})
            return dict(scoped(db,"incidents",id,tenant))
    @app.get("/api/docs")
    def docs(user=Depends(authorize)):
        with connect(path) as db:return [dict(r) for r in db.execute("SELECT * FROM docs WHERE tenant=? ORDER BY id DESC",(user[0],))]
    @app.post("/api/docs",status_code=201)
    def create_doc(body:Document,user=Depends(authorize)):
        tenant,actor,_=user
        quarantined=bool(SUSPICIOUS.search(body.title+" "+body.body))
        with connect(path) as db:
            id=db.execute("INSERT INTO docs(tenant,title,body,quarantined,created) VALUES(?,?,?,?,?)",(tenant,body.title,body.body,int(quarantined),time.time())).lastrowid
            audit(db,tenant,actor,"document.quarantined" if quarantined else "document.ingested",f"doc:{id}",{"quarantined":quarantined})
            return dict(scoped(db,"docs",id,tenant))
    @app.get("/api/incidents/{id}/proposals")
    def proposals(id:int,user=Depends(authorize)):
        with connect(path) as db:
            scoped(db,"incidents",id,user[0])
            return [render_proposal(r) for r in db.execute("SELECT * FROM proposals WHERE incident_id=? AND tenant=? ORDER BY id DESC",(id,user[0]))]
    @app.post("/api/incidents/{id}/triage",status_code=201)
    def triage(id:int,user=Depends(authorize)):
        tenant,actor,_=user
        with connect(path) as db:
            incident=scoped(db,"incidents",id,tenant)
            query=incident["title"]+" "+incident["symptoms"]
            evidence=retrieve(db,tenant,query)
        plan=deterministic_plan(query,evidence)
        diagnosis,mode=model_summary(query,plan)
        cited=[{k:d[k] for k in ("id","title","body","score","matched")} for d in plan["evidence"]]
        state="pending" if plan["action"] else "abstained"
        with connect(path) as db:
            pid=db.execute("INSERT INTO proposals(tenant,incident_id,diagnosis,evidence,action,state,mode,created) VALUES(?,?,?,?,?,?,?,?)",(tenant,id,diagnosis,json.dumps(cited),plan["action"],state,mode,time.time())).lastrowid
            audit(db,tenant,actor,"proposal.created",f"proposal:{pid}",{"state":state,"action":plan["action"],"citations":[d["id"] for d in cited],"mode":mode})
            return render_proposal(scoped(db,"proposals",pid,tenant))
    @app.post("/api/proposals/{id}/decision")
    def decision(id:int,body:Decision,user=Depends(approver)):
        tenant,actor,_=user
        with connect(path) as db:
            db.execute("BEGIN IMMEDIATE")
            proposal=scoped(db,"proposals",id,tenant)
            if proposal["state"]!="pending":raise HTTPException(409,"Proposal is not pending")
            state="approved" if body.accept else "rejected"
            db.execute("UPDATE proposals SET state=?,decided_by=? WHERE tenant=? AND id=?",(state,actor,tenant,id))
            audit(db,tenant,actor,"proposal."+state,f"proposal:{id}",{})
            return render_proposal(scoped(db,"proposals",id,tenant))
    @app.post("/api/proposals/{id}/execute")
    def execute(id:int,user=Depends(approver)):
        tenant,actor,_=user
        with connect(path) as db:
            db.execute("BEGIN IMMEDIATE")
            proposal=scoped(db,"proposals",id,tenant)
            if proposal["state"]=="executed":return render_proposal(proposal)
            if proposal["state"]!="approved" or proposal["action"] not in ACTIONS:raise HTTPException(409,"Approved allowlisted action required")
            incident=scoped(db,"incidents",proposal["incident_id"],tenant)
            # Strictly synthetic, fixed output. No shell, subprocess, or network access.
            result={"sandbox":True,"action":proposal["action"],"service":incident["service"],"observations":ACTIONS[proposal["action"]]["result"]}
            db.execute("UPDATE proposals SET state='executed',result=? WHERE tenant=? AND id=?",(json.dumps(result),tenant,id))
            audit(db,tenant,actor,"sandbox.executed",f"proposal:{id}",{"sandbox":True,"action":proposal["action"]})
            return render_proposal(scoped(db,"proposals",id,tenant))
    @app.get("/api/audit")
    def audits(user=Depends(authorize)):
        with connect(path) as db:
            return [{**dict(r),"details":json.loads(r["details"])} for r in db.execute("SELECT * FROM audit WHERE tenant=? ORDER BY id DESC LIMIT 200",(user[0],))]
    app.mount("/",StaticFiles(directory=Path(__file__).parent/"static",html=True),name="web")
    return app

app=create_app()
