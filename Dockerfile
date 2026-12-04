# Single-container deployment for Render (Docker runtime, Free plan).
#
# Stage 1 builds the Angular front end, stage 2 publishes the ASP.NET Core app,
# stage 3 runs the published app and serves the Angular build from wwwroot,
# so the page and the SignalR hub share one origin.

FROM node:22-alpine AS frontend
WORKDIR /src/frontend-angular
COPY frontend-angular/package.json frontend-angular/package-lock.json ./
RUN npm ci
COPY frontend-angular/ ./
RUN npx ng build --configuration production \
 && ( [ -f dist/whiteboard-ui/browser/index.html ] \
      && mkdir -p /out && cp -a dist/whiteboard-ui/browser/. /out/ \
      || ( [ -f dist/whiteboard-ui/index.html ] \
           && mkdir -p /out && cp -a dist/whiteboard-ui/. /out/ ) ) \
 && test -f /out/index.html

FROM mcr.microsoft.com/dotnet/sdk:8.0 AS backend
WORKDIR /src
COPY backend/whiteboard/whiteboard.csproj backend/whiteboard/
RUN dotnet restore backend/whiteboard/whiteboard.csproj
COPY backend/whiteboard/ backend/whiteboard/
# The repo carries Windows bin/obj folders; drop them before publishing.
RUN rm -rf backend/whiteboard/bin backend/whiteboard/obj
RUN dotnet publish backend/whiteboard/whiteboard.csproj -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS final
WORKDIR /app
COPY --from=backend /app/publish .
COPY --from=frontend /out ./wwwroot
# Render routes public traffic to port 10000 by default.
ENV ASPNETCORE_HTTP_PORTS=10000
EXPOSE 10000
ENTRYPOINT ["dotnet", "whiteboard.dll"]
