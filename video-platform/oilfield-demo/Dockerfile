FROM python:3.12-slim
RUN python -m pip install --no-cache-dir paho-mqtt==2.1.0
WORKDIR /app
COPY simulator.py catalog.json ./
ENV PYTHONUNBUFFERED=1
USER 10001:10001
ENTRYPOINT ["python", "/app/simulator.py"]
