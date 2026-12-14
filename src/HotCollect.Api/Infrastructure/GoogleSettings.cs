namespace HotCollect.Infrastructure;

public static class GoogleSettings
{
    public static bool IsConfigured(IConfiguration configuration) =>
        configuration.GetValue<bool>("Authentication:Google:Enabled") &&
        !string.IsNullOrWhiteSpace(configuration["Authentication:Google:ClientId"]) &&
        !string.IsNullOrWhiteSpace(configuration["Authentication:Google:ClientSecret"]);
}
