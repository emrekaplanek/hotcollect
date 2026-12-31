"""Read only the selected Coolify environment. Never print values."""
import json
import re
import subprocess
import sys
from pathlib import Path

root = Path('/opt/hotcollect')
stage, directory = sys.argv[1:3]
uuid = dict(line.strip().split('=',1) for line in (root/'ids').read_text().splitlines())
keys = """Authentication__Google__Enabled Authentication__Google__ClientId
Authentication__Google__ClientSecret Authentication__Apple__Enabled Authentication__Apple__ClientId
Authentication__Apple__TeamId Authentication__Apple__KeyId Authentication__Apple__PrivateKey
Authentication__OwnerAdminEmail Authentication__AdminEmails Gemini__ApiKey Gemini__Model
Gemini__Tier Gemini__ProductionTermsReviewed Gemini__FreeTrialAccepted""".split()
limits = {'Gemini__DailyUserLimit':'30', 'Gemini__MinuteUserLimit':'10', 'Gemini__DailyAdminLimit':'50'}
keys.extend(limits)
own_domain = 'HC_DOMAIN'
mapping = {'OWNER':'HC_DATABASE_OWNER_PASSWORD','PASSWORD':'HC_DATABASE_APP_PASSWORD','KEY':'DataProtection__KeySecret'}
seed = {}
old = root/stage/'.env'
if old.exists():
    for line in old.read_text().splitlines():
        name,value = line.split('=',1)
        if not re.fullmatch('[a-f0-9]{64}',value):
            sys.exit('Unexpected initial secret format')
        seed[mapping[name]] = value
request = dict(project=uuid['project'],uuid=uuid[stage],stage=stage,seed=seed,defaults=limits,keys=keys+list(mapping.values())+[own_domain])
proc = subprocess.run(['docker','exec','-i','-w','/var/www/html','coolify','php','-r',
                                  (root/'coolify.php').read_text()],input=json.dumps(request).encode(), stdout=subprocess.PIPE)
if proc.returncode:
    sys.exit('Coolify sync stopped safely: '+stage)
output = proc.stdout
try:
    values = json.loads(output)
except ValueError:
    sys.exit('Unexpected Coolify response')
for field in mapping.values():
    if not re.fullmatch('[a-f0-9]{64}',values.get(field,'')):
        sys.exit('Missing or invalid managed secret: '+field)
for field in keys:
    if field not in values or any(ch in values[field] for ch in '\r\n\0'):
        sys.exit('Missing or multiline field: '+field)
    if field in limits and not re.fullmatch('[1-9][0-9]{0,6}',values[field]):
        sys.exit('Expected a positive integer: '+field)
    if field.endswith(('Enabled','Reviewed','Accepted')) and values[field].lower() not in ('true','false'):
        sys.exit('Expected true or false: '+field)
for provider,parts in [('Google',['ClientId','ClientSecret']),('Apple',['ClientId','TeamId','KeyId','PrivateKey'])]:
    prefix = 'Authentication__'+provider+'__'
    if values[prefix+'Enabled'].lower()=='true' and not all(values[prefix+p].strip() for p in parts):
        sys.exit(provider+' configuration incomplete')
# Optional: the permanent address, a bare lower-case host name. Absent means only the first address is served.
domain = values.get(own_domain,'').strip()
if domain and not re.fullmatch(r'(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}',domain):
    sys.exit('Expected a host name such as example.com: '+own_domain)
path = Path(directory)
(path/'domain').write_text(domain)
(path/'db').write_text(''.join(f'{k}={values[v]}\n' for k,v in mapping.items()))
(path/'app').write_text(''.join(f'{k}={values[k]}\n' for k in keys if values[k]))
print(stage, 'Coolify settings verified:', len(values))
