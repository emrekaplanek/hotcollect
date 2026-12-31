import { useRouter } from "expo-router";
import React from "react";
import { useApp } from "@/lib/state";
import { GettingStarted } from "@/screens/home";
import { ReportProblem } from "@/screens/problems";
import { LegalLinks } from "@/screens/legal";
import { useScanLimit } from "@/screens/pro-offer";
import { Button, Panel, Screen, T } from "@/ui/kit";

const Box = ({ title, children }: { title: string; children: React.ReactNode }) => <Panel><T kind="h2">{title}</T>{children}</Panel>;
export default function Help() {
  const { signedIn } = useApp();
  const router = useRouter();
  const limit = useScanLimit();
  return (
    <Screen title="Yardım ve Gizlilik">
      <GettingStarted force />
      <Box title="Fotoğrafla arama">
        <T>Kartonetli aramada yazı ve ürün kodu önce cihazında okunur. Kartonetsiz aramada önce taban yazısı cihazında okunur; sonuç çıkmazsa ve izin verdiysen yapay zekâ gövde, renk ve jant ayrıntılarına bakar. Aydınlık ortamda, yansımayı azaltarak çekim yap. Sonuçları katalog bilgileriyle kontrol ederek doğru aracı sen seçersin.</T>
        <T>Yapay zekâ sonuçları tahmindir. Kamera açılmazsa galeriden fotoğraf seçebilir veya katalogda arayabilirsin.</T>
      </Box>
      <Box title="Hot Point nasıl kazanılır?">
        <T>Bir araç için ilk onaylanan fotoğraf katkın 1 Hot Point kazandırır. Aynı araç veya aynı görsel tekrar puan kazandırmaz. Ücretsiz {limit === undefined ? "" : `${limit} `}yapay zekâ taraman bitince her tarama için 1 Hot Point kullanabilirsin; sonuç alınamazsa puanın geri verilir. Puan parayla alınıp satılamaz.</T>
        {signedIn ? <Button title="Puan ve katkı geçmişimi gör" onPress={() => router.push("/settings")} /> : null}
      </Box>
      <Box title="Fotoğrafların ve verilerin">
        <T>Kişisel fotoğrafların, notların ve alış bilgilerin hesabına özeldir. Koleksiyonun ve listelerin yalnız sen paylaşmayı açarsan görünür. Görsel analiz için Google Gemini’ye gönderim ayrı onay ister. Bu fotoğraflar 30 gün saklanır, kötüye kullanımı önlemek için yetkili yöneticiler inceleyebilir ve sonra silinir. Hepsini Taramalarım ekranında görürsün. Katalogda fotoğraf yayımlamak için ayrıca paylaşım izni ve yönetici onayı gerekir.</T>
        <T>Katalogda bulamadığın bir aracı “Koleksiyonda eksik, bildir” ile gönderebilirsin. Fotoğraflarını yöneticiler inceler ve gerekirse Google Gemini ile değerlendirir; bildirim sonuçlanınca silinir. Yalnız izin verdiğin fotoğraflar katalogda yayımlanabilir.</T>
        <T>Ayarlarım ekranındaki Fotoğraflarım bölümünden fotoğrafını silebilir ve paylaşım iznini geri çekebilirsin. Bu işlem katalog aracını veya koleksiyon kayıtlarını silmez. Kazanılmış puan ve işlem kayıtları korunur.</T>
        <T>Hesabını Ayarlarım ekranının sonundaki Hesabımı Sil düğmesiyle silebilirsin; web uygulamasında da aynı düğme vardır. Koleksiyonun, listelerin, fotoğrafların ve topluluk metinlerin hemen ve kalıcı olarak silinir. Denetim kayıtları kimliğin kaldırılarak saklanır.</T>
        <T>Uygulama kullanım ölçümü veya Firebase içermez. Standart planda Google AdMob reklamları açılırsa yalnız kişiselleştirilmemiş reklam istenir; yasanın gerektirdiği bölgelerde önce iznin sorulur.</T>
        <LegalLinks />
        <T>Bu sayfa mevcut uygulama davranışını açıklar; hukuken onaylanmış kullanım sözleşmesi değildir.</T>
      </Box>
      <Box title="Destek ve kullanım bilgisi">
        {signedIn ? <ReportProblem /> : null}
        <T kind="small">HotCollect bağımsız bir koleksiyon uygulamasıdır. Katalog görselleri ve markalar ilgili hak sahiplerine aittir.</T>
      </Box>
    </Screen>
  );
}
