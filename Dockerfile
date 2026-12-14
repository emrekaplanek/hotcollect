FROM node:24-alpine AS web
WORKDIR /build
COPY client/package*.json client/
RUN npm ci --prefix client
COPY client/ client/
RUN npm --prefix client run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api
WORKDIR /build
COPY src/HotCollect.Api/ src/HotCollect.Api/
COPY migrations/ migrations/
COPY --from=web /build/src/HotCollect.Api/wwwroot/ src/HotCollect.Api/wwwroot/
RUN --mount=type=cache,target=/root/.nuget/packages dotnet publish src/HotCollect.Api -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=api /app .
ENV ASPNETCORE_HTTP_PORTS=8080 DataDirectory=/data
RUN mkdir -p /data && chown app:app /data
USER app
EXPOSE 8080
ENTRYPOINT ["dotnet", "HotCollect.Api.dll"]
