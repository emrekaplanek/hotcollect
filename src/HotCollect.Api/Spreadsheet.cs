using System.IO.Compression;
using System.Text;
using System.Xml;
namespace HotCollect;
public static class Spreadsheet
{
    public static byte[] Export(IEnumerable<Car> cars)
    {
        using var stream = new MemoryStream();
        using (var zip = new ZipArchive(stream, ZipArchiveMode.Create, true))
        {
            void Entry(string path, string xml) { using var w = new StreamWriter(zip.CreateEntry(path).Open(), new UTF8Encoding(false)); w.Write(xml); }
            Entry("[Content_Types].xml", "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/></Types>");
            Entry("_rels/.rels", "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>");
            Entry("xl/workbook.xml", "<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheets><sheet name=\"Koleksiyon\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>");
            Entry("xl/_rels/workbook.xml.rels", "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/></Relationships>");
            using var sheet = zip.CreateEntry("xl/worksheets/sheet1.xml").Open();
            using var xml = XmlWriter.Create(sheet, new XmlWriterSettings { Encoding = new UTF8Encoding(false) });
            const string ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
            xml.WriteStartElement("worksheet", ns); xml.WriteStartElement("sheetData", ns);
            void Row(IEnumerable<object?> cells) { xml.WriteStartElement("row", ns); foreach (var cell in cells) { xml.WriteStartElement("c", ns); xml.WriteAttributeString("t", "inlineStr"); xml.WriteStartElement("is", ns); xml.WriteElementString("t", ns, new string((cell?.ToString() ?? "").Where(c => c >= 32 || c is '\t' or '\r' or '\n').ToArray())); xml.WriteEndElement(); xml.WriteEndElement(); } xml.WriteEndElement(); }
            Row(new[] { "Model", "Marka", "Varyant", "Seri", "Yıl", "Renk", "Ürün kodu", "Adet", "Ambalaj", "Kondisyon", "Alış fiyatı", "Para birimi", "Listeler", "Not" });
            foreach (var c in cars) Row(new object?[] { c.Name, c.Brand, c.Variant, c.Series, c.Year, c.Color, c.ProductCode, c.Quantity, c.Packaging, c.Condition, c.PurchasePrice, c.Currency, string.Join(";", c.Lists), c.Notes });
            xml.WriteEndElement(); xml.WriteEndElement();
        }
        return stream.ToArray();
    }
}
