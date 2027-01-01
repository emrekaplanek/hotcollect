FROM node:24-alpine AS web
WORKDIR /build
COPY client/package*.json client/
RUN npm ci --prefix client
COPY client/ client/
COPY localization/ localization/
RUN npm --prefix client run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api
WORKDIR /build
COPY src/HotCollect.Api/*.csproj src/HotCollect.Api/packages.lock.json src/HotCollect.Api/
# Packages stay in this layer: a cache mount would be empty where only the layer cache is restored (CI).
RUN dotnet restore src/HotCollect.Api --locked-mode
COPY src/HotCollect.Api/ src/HotCollect.Api/
COPY migrations/ migrations/
COPY localization/backend/ localization/backend/
COPY --from=web /build/src/HotCollect.Api/wwwroot/ src/HotCollect.Api/wwwroot/
RUN dotnet publish src/HotCollect.Api -c Release --no-restore -o /app

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=api /app .
# Set by the release workflow; a local build is marked as such.
ARG VERSION=local
ARG REVISION=unknown
ARG BUILD_DATE=
LABEL org.opencontainers.image.title="HotCollect web and backend" org.opencontainers.image.version=$VERSION org.opencontainers.image.revision=$REVISION
ENV ASPNETCORE_HTTP_PORTS=8080 DataDirectory=/data
ENV Release__Version=$VERSION Release__Revision=$REVISION Release__BuiltAt=$BUILD_DATE
RUN mkdir -p /data && chown app:app /data
USER app
EXPOSE 8080
ENTRYPOINT ["dotnet", "HotCollect.Api.dll"]
