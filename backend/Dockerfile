FROM python:3.13-slim
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app backend/app
CMD ["python","-m","uvicorn","backend.app.main:app","--host","0.0.0.0"]
