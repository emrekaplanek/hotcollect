"""Import a Google OAuth Web client JSON into private Compose configuration.

No credentials are printed. Existing application/database configuration is preserved.
"""
import argparse
import json
import os
import re
import tempfile
from pathlib import Path


def configure(credentials: Path, target: Path, callback: str):
    try:
        document = json.loads(credentials.read_text())
    except (OSError, ValueError):
        raise SystemExit('OAuth JSON dosyası okunamadı; dosya yolunu ve biçimini kontrol edin.') from None
    web = document.get('web') if isinstance(document, dict) else None
    if not isinstance(web, dict):
        raise SystemExit('Google OAuth "Web application" istemcisi gerekli; masaüstü istemcisi kullanılamaz.')
    client_id, secret = web.get('client_id'), web.get('client_secret')
    if not isinstance(client_id, str) or not re.fullmatch(r'[A-Za-z0-9._-]+\.apps\.googleusercontent\.com', client_id):
        raise SystemExit('OAuth istemci kimliği eksik veya geçersiz.')
    if not isinstance(secret, str) or not re.fullmatch(r'[A-Za-z0-9._-]+', secret):
        raise SystemExit('OAuth istemci gizli anahtarı eksik veya geçersiz.')
    if callback not in web.get('redirect_uris', []):
        raise SystemExit('Önce Google istemcisinde callback adresini kaydedin ve JSON dosyasını yeniden indirin: ' + callback)
    if not target.exists():
        raise SystemExit('Önce veritabanı için özel .env dosyasını oluşturun; mevcut bağlantı ayarları korunmalıdır.')
    values = {'Authentication__Google__Enabled': 'true', 'Authentication__Google__ClientId': client_id, 'Authentication__Google__ClientSecret': secret}
    content = target.read_text()
    for key, value in values.items():
        pattern = re.compile(r'^' + re.escape(key) + r'=.*$', re.MULTILINE)
        line = key + "='" + value + "'"
        content = pattern.sub(line, content) if pattern.search(content) else content.rstrip('\n') + '\n' + line + '\n'
    fd, temporary = tempfile.mkstemp(prefix='.oauth-', dir=target.parent)
    try:
        os.fchmod(fd, 0o600)
        with os.fdopen(fd, 'w') as output:
            output.write(content)
        os.replace(temporary, target)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--credentials', required=True, type=Path)
    parser.add_argument('--callback', default='http://localhost:3000/signin-google')
    args = parser.parse_args()
    configure(args.credentials, Path('.env'), args.callback)
    print('Google OAuth ayarları özel .env dosyasına aktarıldı; gizli değerler gösterilmedi. Docker Compose uygulamasını yeniden başlatın.')
