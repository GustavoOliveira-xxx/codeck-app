# Imagem única da API + frontend (mesma origem). O executor roda em processo/host separado (executor/Dockerfile).
FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM eclipse-temurin:21-jdk-alpine AS api
WORKDIR /src
COPY backend/.mvn .mvn
COPY backend/mvnw backend/pom.xml ./
RUN ./mvnw -q -B dependency:go-offline
COPY backend/src src
RUN ./mvnw -q -B -DskipTests package

FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S codeck && adduser -S codeck -G codeck
WORKDIR /app
COPY --from=api /src/target/codeck-backend-1.0.0.jar app.jar
COPY --from=web /web/dist ./web
COPY content ./content
ENV CODECK_FRONTEND_DIST=/app/web CODECK_CONTENT_DIR=/app/content SPRING_PROFILES_ACTIVE=tidb,prod JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75"
USER codeck
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:${PORT:-8080}/actuator/health || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
