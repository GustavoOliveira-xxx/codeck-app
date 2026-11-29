# Executor isolado. Precisa de acesso a um daemon Docker dedicado (host próprio ou VM), nunca ao da API.
# Cada execução cria um contêiner descartável sem rede; veja docs/EXECUCAO.md.
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
COPY src src
RUN ./mvnw -q -B -DskipTests package

FROM eclipse-temurin:21-jre-alpine
RUN apk add --no-cache docker-cli
COPY --from=build /src/target/codeck-executor-1.0.0.jar /app/executor.jar
ENV CODECK_EXECUTOR_BIND=0.0.0.0 CODECK_EXECUTOR_PORT=8090
EXPOSE 8090
ENTRYPOINT ["java", "-jar", "/app/executor.jar"]
