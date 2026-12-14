using HotCollect.Domain;
using SkiaSharp;
namespace HotCollect.Infrastructure;

public static class ImageProcessor
{
    static readonly SemaphoreSlim Decoders = new(2,2);
    public static async Task<byte[]> Clean(ScanImage input, CancellationToken ct)
    {
        await Decoders.WaitAsync(ct);
        try { return Decode(input,ct); }
        finally { Decoders.Release(); }
    }
    static byte[] Decode(ScanImage input, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        if (input is null || input.MimeType is not ("image/jpeg" or "image/png" or "image/webp") || input.Data is null || input.Data.Length > 5_400_000) throw new AppError(400, "JPEG, PNG veya WebP seçin (en fazla 4 MB). HEIC önce dönüştürülmelidir.");
        byte[] bytes;
        try { bytes = Convert.FromBase64String(input.Data); } catch (FormatException) { throw new AppError(400, "Geçersiz görsel verisi."); }
        if (bytes.Length is < 32 or > 4_000_000) throw new AppError(400, "Görsel boyutu geçersiz.");
        var signature = input.MimeType switch
        {
            "image/jpeg" => bytes[0] == 0xff && bytes[1] == 0xd8 && bytes[2] == 0xff,
            "image/png" => bytes.AsSpan(0,8).SequenceEqual(new byte[]{137,80,78,71,13,10,26,10}),
            "image/webp" => bytes.AsSpan(0,4).SequenceEqual("RIFF"u8) && bytes.AsSpan(8,4).SequenceEqual("WEBP"u8),
            _ => false
        };
        if (!signature) throw new AppError(400, "Dosya içeriği ve formatı uyuşmuyor.");
        using var data = SKData.CreateCopy(bytes);
        using var codec = SKCodec.Create(data) ?? throw new AppError(400, "Görsel dosyası bozuk.");
        if (codec.FrameCount>1) throw new AppError(400,"Animasyonlu görseller desteklenmiyor; tek kare fotoğraf seçin.");
        var w = codec.Info.Width; var h = codec.Info.Height;
        if ((long)w*h > 20_000_000 || w < 160 || h < 160) throw new AppError(400, "Görsel en az 160×160 ve en fazla 20 megapiksel olmalı.");
        using var bitmap = new SKBitmap(new SKImageInfo(w,h,SKColorType.Rgba8888,SKAlphaType.Premul));
        if (codec.GetPixels(bitmap.Info,bitmap.GetPixels()) != SKCodecResult.Success) throw new AppError(400, "Görsel güvenli biçimde çözümlenemedi.");
        var origin = codec.EncodedOrigin;
        var transpose = origin is SKEncodedOrigin.LeftTop or SKEncodedOrigin.RightTop or SKEncodedOrigin.RightBottom or SKEncodedOrigin.LeftBottom;
        var outW = transpose ? h : w; var outH = transpose ? w : h;
        var ratio = Math.Min(1f,1600f/Math.Max(outW,outH));
        using var surface = SKSurface.Create(new SKImageInfo((int)(outW*ratio),(int)(outH*ratio))) ?? throw new AppError(400,"Görsel işlenemedi.");
        var canvas = surface.Canvas; canvas.Clear(SKColors.White); canvas.Scale(ratio);
        var matrix = origin switch
        {
            SKEncodedOrigin.TopRight => new SKMatrix { ScaleX=-1,ScaleY=1,TransX=w,Persp2=1 },
            SKEncodedOrigin.BottomRight => new SKMatrix { ScaleX=-1,ScaleY=-1,TransX=w,TransY=h,Persp2=1 },
            SKEncodedOrigin.BottomLeft => new SKMatrix { ScaleX=1,ScaleY=-1,TransY=h,Persp2=1 },
            SKEncodedOrigin.LeftTop => new SKMatrix { SkewX=1,SkewY=1,Persp2=1 },
            SKEncodedOrigin.RightTop => new SKMatrix { SkewX=-1,SkewY=1,TransX=h,Persp2=1 },
            SKEncodedOrigin.RightBottom => new SKMatrix { SkewX=-1,SkewY=-1,TransX=h,TransY=w,Persp2=1 },
            SKEncodedOrigin.LeftBottom => new SKMatrix { SkewX=1,SkewY=-1,TransY=w,Persp2=1 },
            _ => SKMatrix.Identity
        };
        canvas.Concat(matrix); using var decoded = SKImage.FromBitmap(bitmap); canvas.DrawImage(decoded,0,0,new SKSamplingOptions(SKFilterMode.Linear)); canvas.Flush();
        using var output = surface.Snapshot(); using var encoded = output.Encode(SKEncodedImageFormat.Jpeg,88);
        // Fresh encoding retains only pixels; EXIF, GPS, IPTC and source metadata are absent.
        return encoded.ToArray();
    }
}
