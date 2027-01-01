using System.Text.Json;
namespace HotCollect.Domain;

// Code lets an app react to one exact situation, such as "pro_required", without comparing messages.
public sealed class AppError(int status, string message, string? code = null) : Exception(message) { public int Status { get; } = status; public string? Code { get; } = code; }
public record CatalogQuery(string? Q = null, string? Brand = null, string? Model = null, string? Year = null, string? Series = null, string? Color = null, string? Type = null, string? Rarity = null, string? Owned = null, bool Wishlist = false, string Sort = "name", string? Seed = null, int Page = 1, int PageSize = 24, string? OcrSku = null, string? OcrModel = null, bool OcrPrefix = false, string? OcrFuzzy = null, string? OcrAnchor = null, string? OcrLoose = null, bool WithImage = false);
public record InstanceInput(string Condition = "Unknown", string Packaging = "Unknown", decimal? PurchasePrice = null, string Currency = "TRY", DateOnly? PurchaseDate = null, string Notes = "", int Version = 1)
{
    public void Validate()
    {
        if (Condition is not ("Mint" or "Good" or "Worn" or "Unknown") || Packaging is not ("Carded" or "Loose" or "Unknown") || PurchasePrice < 0 || PurchasePrice > 999999999999 || !System.Text.RegularExpressions.Regex.IsMatch(Currency ?? "", @"\A[A-Z]{3}\z") || Notes is null || Notes.Length > 4000 || Version < 1)
            throw new AppError(400, "Fiziksel araç bilgilerini kontrol et.");
    }
}
public record CollectionInput(Guid VariantId, InstanceInput Instance, bool AddCopy = false);
public record ListInput(string Name, string Description = "");
public record VariantInput(Guid VariantId);
public record MoveInput(Guid TargetListId);
public record RecognitionInput(string ScanType, ScanImage[] Images, bool AiConsent, bool UseHotPoint = false);
public record VerificationInput(Guid AnalysisId, string Description = "");
public record SupplementInput(Guid AnalysisId, string Description, int Version);
public record PhotoCorrectionInput(Guid VariantId, string Reason);
public record ReviewInput(string Status, string Notes, Guid? VariantId, int Version, Guid? RelatedId = null);
public record PhotoInput(Guid VariantId, ScanImage Image, bool Consent = false, Guid? InstanceId = null, Guid? ListId = null, bool AiConsent = false, bool VariantConfirmed = false);
public record ReportInput(string Reason, string Notes = "");
public record ReasonInput(string? Reason);
public record Features
{
    public string? Brand { get; init; }
    public string? ModelName { get; init; }
    public string? VehicleType { get; init; }
    public string? Color { get; init; }
    public string? WheelType { get; init; }
    public string? Tampos { get; init; }
    public string? ProductCode { get; init; }
    public int? ReleaseYear { get; init; }
    public string? Series { get; init; }
    public string? PackagingStatus { get; init; }
    public string? TreasureHuntIndicators { get; init; }
    public string? SuperTreasureHuntIndicators { get; init; }
    public string[] AdditionalVisualAttributes { get; init; } = [];
    public string[] ConfidenceIndicators { get; init; } = [];
    public string[] CandidateSuggestions { get; init; } = [];
    public string[] SuggestedAngles { get; init; } = [];
    public Moderation? ModerationResult { get; init; }
}
public record Moderation(string Status, bool? Safe, bool? CorrectVariant, bool? SufficientQuality, string[] Reasons);
public record ResearchField(JsonElement Value, string Basis);
public record VehicleResearch(Dictionary<string, ResearchField> Fields, string[] Notes, bool IsMock, string Model);
public interface IVehicleResearcher { Task<VehicleResearch> Research(ScanImage[] images, string packaging, string sku, string modelName, Dictionary<string, string[]> known, CancellationToken ct); }
public record AiAnalysis(Features Features, bool IsMock, string Model, int? Tokens);
public record Match(Guid VariantId, JsonElement Catalog, double Score, string[] Reasons, Guid? PhotoId = null);
public interface IVehicleAnalyzer { Task<AiAnalysis> Analyze(ScanImage[] images, string scanType, JsonElement? expected, CancellationToken ct); }

public record PhotoReviewInput(string Decision, string? Reason, bool Confirmed = false);

public record CollectionQuery(string? Q = null, string? Packaging = null, string? Rarity = null, int Page = 1, string? Stat = null, string? Value = null, bool Missing = false, string? ScopeYear = null, string? ScopeSegment = null, int PageSize = 24, string? Brand = null, string? Year = null, string? Series = null, string? Color = null, string? Type = null, string? Model = null);

public record BulkListInput(Guid[] VariantIds);
public record InstanceVersion(Guid Id, int Version);
public record BulkInstanceInput(InstanceVersion[] Instances, string? Condition = null, string? Packaging = null);

public record AdminGrantInput(string Role, string[] Permissions, bool Active, string Reason, int Version = 0);
public record AccountActionInput(string Action, string Reason, int Version, DateTimeOffset? Until = null);
public record AppealInput(string Message);
public record AppealReviewInput(string Resolution);
public record GarageInput(string Username,string Slug,string DisplayName,string Name,string Bio,string Tags,bool Public,bool ShowCounts,bool ShowRarity,bool ShowSpending,bool RankSpending,bool ShareActivity,bool CommentsEnabled,bool SocialNotifications,Guid[] Featured,int Version=0,Dictionary<string,bool>? NotificationPreferences=null,bool? ShowCollection=null,bool? ShowLists=null,bool? ShareCollection=null,bool? SearchVisible=null);
public record SocialInput(bool Active);
public record UsernameInput(string? Username);
public record CoverInput(string? Cover);
public record CommunityTextInput(string Kind,string Body,string Title="",Guid? Garage=null,Guid? Category=null,Guid? Parent=null,int Version=0,string PostType="Discussion",Guid? Variant=null,Guid? Space=null,Guid? List=null,ScanImage? Image=null,bool PhotoConsent=false,bool RemovePhoto=false,bool RulesAccepted=false);
public record CommunityDecision(string Decision,string Reason,int Version,bool? Locked=null,bool? Pinned=null,Guid? Category=null,bool PhotoReviewed=false);
public record CategoryInput(string Name,bool AdminOnly,bool Archived,int Position);
public record ReportTextInput(string Reason);
public record PublicListInput(bool Public);
public record DeleteAccountInput(string Confirmation,string Reason,int Version);

public record SpaceInput(string Name,string Description="",bool Public=true,int Version=0);
public record SpaceMemberInput(Guid VariantId,bool Active);
public record ListSpaceInput(Guid? Space);

public record AccountAppealDecisionInput(string Decision,string Resolution,int Version,int AccountVersion);
