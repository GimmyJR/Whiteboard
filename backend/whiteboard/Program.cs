using whiteboard.Hubs;

namespace whiteboard
{
    public class Program
    {
        public static void Main(string[] args)
        {
            var builder = WebApplication.CreateBuilder(args);

            builder.Services.AddControllers();
            builder.Services.AddEndpointsApiExplorer();
            builder.Services.AddSwaggerGen();
            builder.Services.AddSignalR();
            builder.Services.AddCors(options =>
            {
                options.AddPolicy("CorsPolicy", policy =>
                {
                    // Every origin the Angular app can be served from during
                    // development. Add your deployed front-end URL here too.
                    policy.WithOrigins(
                              "http://localhost:4200",
                              "http://127.0.0.1:4200",
                              "http://localhost:5088",
                              "http://127.0.0.1:5500")
                          .AllowAnyHeader()
                          .AllowAnyMethod()
                          .AllowCredentials();
                });
            });

            var app = builder.Build();

            if (app.Environment.IsDevelopment())
            {
                app.UseSwagger();
                app.UseSwaggerUI();
            }

            // Optional: serve the built Angular app from wwwroot, so one process
            // can host both the page and the hub after a deployment.
            app.UseDefaultFiles();
            app.UseStaticFiles();

            app.UseCors("CorsPolicy");

            app.UseRouting();

            app.MapHub<Whiteboardhub>("/whiteboardhub");

            app.UseAuthorization();

            app.MapControllers();

            // Client-side routes (/join, /board/demo) are not files: send them the
            // Angular index.html so a refresh or a shared link still works.
            app.MapFallbackToFile("index.html");

            app.Run();
        }
    }
}
