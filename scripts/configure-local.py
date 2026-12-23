"""Create a private Compose env file from an existing local PostgreSQL secret.
Never prints credentials and never edits HotMigrator. An existing .env is only changed with --harden,
which moves the owner connection to the migration step and adds a restricted role and a session key secret.
"""
import argparse
import os
import re
import secrets
import tempfile
from pathlib import Path

APP_ROLE = 'hotcollect_app'
CATALOG, OWNER, SECRET = 'ConnectionStrings__Catalog', 'ConnectionStrings__Migrations', 'DataProtection__KeySecret'


def harden(content: str) -> str:
    """Return the env text with separate owner/app connections and a key secret; running it twice changes nothing."""
    def read(key):
        found = re.search(r'^' + key + r'=(.*)$', content, re.MULTILINE)
        return found.group(1).strip() if found else ''

    if not read(OWNER):
        owner = read(CATALOG)
        if not owner:
            raise SystemExit(CATALOG + ' bulunamadı; .env değiştirilmedi.')
        quote = owner[0] if owner[0] in '\'"' and owner[-1] == owner[0] else ''
        plain = owner[1:-1] if quote else owner
        # The password is last in generated files, but accept any order; quoted values may contain semicolons.
        rest = re.sub(r'(?i)(^|;)\s*(username|user id|password)\s*=\s*("(?:[^"]|"")*"|[^;]*)', '', plain).strip(';')
        app = f'{rest};Username={APP_ROLE};Password={secrets.token_hex(32)}'
        content = re.sub(r'^' + CATALOG + r'=.*$', lambda _: f"{CATALOG}='{app}'\n{OWNER}={owner}", content, count=1, flags=re.MULTILINE)
    if not read(SECRET):
        content = re.sub(r'^' + SECRET + r'=.*\n?', '', content, flags=re.MULTILINE)
        content = content.rstrip('\n') + f"\n{SECRET}='{secrets.token_urlsafe(48)}'\n"
    return content


def write(target: Path, content: str):
    fd, temporary = tempfile.mkstemp(prefix='.env-', dir=target.parent)
    try:
        os.chmod(temporary, 0o600)
        with os.fdopen(fd, 'w', encoding='utf-8') as output:
            output.write(content)
        os.replace(temporary, target)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def create(source: Path) -> str:
    values = {}
    for line in source.read_text(encoding='utf-8').splitlines():
        if line.strip() and not line.lstrip().startswith('#') and '=' in line:
            key, value = line.split('=', 1)
            values[key.strip()] = value.strip().strip('"\'')
    password = values.get('POSTGRES_PASSWORD')
    if not password:
        raise SystemExit('POSTGRES_PASSWORD bulunamadı.')
    # Npgsql double-quoted value escaping; Compose single quotes prevent interpolation.
    escaped = password.replace('"', '""')
    connection = f'Host=host.docker.internal;Port=54329;Database=hotmigrator;Username=hotmigrator;Password="{escaped}"'
    if "'" in connection or '\n' in connection:
        raise SystemExit('Parola için .env dosyasını güvenli biçimde elle yapılandırın.')
    return f"{CATALOG}='{connection}'\n"


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=Path('../hotmigrator/.env'))
    parser.add_argument('--harden', action='store_true', help='mevcut .env dosyasını ayrı roller ve anahtar şifrelemesi için günceller')
    args = parser.parse_args()
    env = Path('.env')
    if args.harden:
        if not env.exists():
            raise SystemExit('.env bulunamadı.')
        before = env.read_text(encoding='utf-8')
        after = harden(before)
        if after == before:
            raise SystemExit('.env zaten güncel; değiştirilmedi.')
        write(env, after)
        print('.env güncellendi; gizli değerler gösterilmedi. Şimdi: docker compose up -d --build --wait app')
    else:
        if env.exists():
            raise SystemExit('.env mevcut; üzerine yazılmadı. Eski dosyayı güncellemek için --harden kullanın.')
        write(env, harden(create(args.source)))
        print('Özel .env oluşturuldu; parola gösterilmedi.')
