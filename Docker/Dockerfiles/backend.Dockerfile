# syntax=docker/dockerfile:1
# Package restore is its own layer, so editing source code does not download packages again.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS restore
WORKDIR /src
ENV DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
COPY Backend/Directory.Build.props Backend/Realm.slnx ./
COPY Backend/src/Realm.Domain/*.csproj src/Realm.Domain/
COPY Backend/src/Realm.Migrations/*.csproj src/Realm.Migrations/
COPY Backend/src/Realm.Migrator/*.csproj src/Realm.Migrator/
COPY Backend/src/Realm.Api/*.csproj src/Realm.Api/
COPY Backend/tests/Realm.UnitTests/*.csproj tests/Realm.UnitTests/
COPY Backend/tests/Realm.IntegrationTests/*.csproj tests/Realm.IntegrationTests/
RUN dotnet restore Realm.slnx

FROM restore AS tests
COPY Backend/ .
RUN dotnet build Realm.slnx -c Release --no-restore
COPY Database/ /database/

FROM restore AS build
COPY Backend/ .
RUN dotnet publish src/Realm.Api -c Release --no-restore -o /out/api && dotnet publish src/Realm.Migrator -c Release --no-restore -o /out/migrator

FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine AS migrator
WORKDIR /app
COPY --from=build /out/migrator .
COPY Database/ /database/
ENV REALM_MIGRATIONS_DIR=/database/Migrations REALM_SEEDS_DIR=/database/Seeds
USER $APP_UID
ENTRYPOINT ["dotnet", "Realm.Migrator.dll"]

FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine AS api
WORKDIR /app
COPY --from=build /out/api .
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Realm.Api.dll"]
