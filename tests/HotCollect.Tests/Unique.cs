/// <summary>
/// Random names for texts the community rules check. A raw Guid now and then holds ten digits in a row,
/// which the rules rightly reject as a phone number, so digits are written as letters.
/// </summary>
static class Unique
{
    public static string Word(int length = 32) =>
        string.Concat(Guid.NewGuid().ToString("N").Select(c => char.IsAsciiDigit(c) ? (char)('g' + (c - '0')) : c))[..length];
}
