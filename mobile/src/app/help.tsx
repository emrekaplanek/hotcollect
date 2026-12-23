import { useRouter } from "expo-router";
import React from "react";
import { Linking } from "react-native";
import { useApp } from "@/lib/state";
import { GettingStarted } from "@/screens/home";
import { Button, Panel, Screen, T } from "@/ui/kit";

const Box = ({ title, children }: { title: string; children: React.ReactNode }) => <Panel><T kind="h2">{title}</T>{children}</Panel>;
export default function Help() {
  const { signedIn } = useApp();
  const router = useRouter();
  return (
    <Screen title="Yardım ve Gizlilik">
      <GettingStarted force />
      <Box title="Fotoğrafla arama">
        <T>Kartonetli aramada yazı ve ürün kodu önce cihazında okunur. Kartonetsiz aramada gövde, renk ve jant ayrıntıları kullanılır. Aydınlık ortamda, yansımayı azaltarak çekim yap. Sonuçları katalog bilgileriyle kontrol ederek doğru aracı sen seçersin.</T>
        <T>Yapay zekâ sonuçları tahmindir. Kamera açılmazsa galeriden fotoğraf seçebilir veya katalogda arayabilirsin.</T>
      </Box>
      <Box title="Hot Point nasıl kazanılır?">
        <T>Bir araç için ilk onaylanan fotoğraf katkın 1 Hot Point kazandırır. Aynı araç veya aynı görsel tekrar puan kazandırmaz. Puan, katalog katkını gösterir; uygulamada ödeme veya harcama işlevi yoktur.</T>
        {signedIn ? <Button title="Puan ve katkı geçmişimi gör" onPress={() => router.push("/settings")} /> : null}
      </Box>
      <Box title="Fotoğrafların ve verilerin">
        <T>Kişisel fotoğrafların, notların ve alış bilgilerin hesabına özeldir. Koleksiyonun ve listelerin yalnız sen paylaşmayı açarsan görünür. Görsel analiz için Google Gemini’ye gönderim ayrı onay ister. Katalogda fotoğraf yayımlamak için ayrıca paylaşım izni ve yönetici onayı gerekir.</T>
        <T>Ayarlarım ekranındaki Fotoğraflarım bölümünden fotoğrafını silebilir ve paylaşım iznini geri çekebilirsin. Bu işlem katalog aracını veya koleksiyon kayıtlarını silmez. Kazanılmış puan ve işlem kayıtları korunur.</T>
        <T>Hesabını Ayarlarım ekranının sonundaki Hesabımı Sil düğmesiyle silebilirsin; web uygulamasında da aynı düğme vardır. Koleksiyonun, listelerin, fotoğrafların ve topluluk metinlerin hemen ve kalıcı olarak silinir. Denetim kayıtları kimliğin kaldırılarak saklanır.</T>
        <T>Bu sayfa mevcut uygulama davranışını açıklar; hukuken onaylanmış kullanım sözleşmesi değildir.</T>
      </Box>
      <Box title="Destek ve kullanım bilgisi">
        <T>Bir sorun bildirirken hangi ekranda olduğunu, beklediğin sonucu ve hata metnini belirt. Fotoğraf, hesap bilgisi veya kişisel notlarını herkese açık sorun kaydına ekleme.</T>
        <Button title="Teknik sorun bildir" onPress={() => void Linking.openURL("https://github.com/emrekaplanek/hotcollect/issues")} />
        <T kind="small">HotCollect bağımsız bir koleksiyon uygulamasıdır. Katalog görselleri ve markalar ilgili hak sahiplerine aittir.</T>
      </Box>
    </Screen>
  );
}
