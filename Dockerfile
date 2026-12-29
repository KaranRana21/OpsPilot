FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
 && useradd -m opspilot \
 && mkdir -p /app/var \
 && chown opspilot:opspilot /app/var
COPY opspilot ./opspilot
COPY fixtures ./fixtures
USER opspilot
ENV OPSPILOT_DB=/app/var/opspilot.sqlite
EXPOSE 8080
CMD ["python","-m","uvicorn","opspilot.api:app","--host","0.0.0.0","--port","8080"]
