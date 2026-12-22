# syntax=docker/dockerfile:1

FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src ./src
RUN mvn -B -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/target/studyhub-backend-*.jar app.jar

EXPOSE 8080
ENV PORT=8080
ENTRYPOINT ["sh", "-c", "exec java -Dserver.port=${PORT} -Dapp.presence.mode=${PRESENCE_MODE:-memory} -Dmanagement.health.redis.enabled=${REDIS_HEALTH_ENABLED:-false} -jar app.jar"]
