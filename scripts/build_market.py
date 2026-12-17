#!/usr/bin/env python3
"""Build assets/data/market.js and market.json from public provider prices.

Source: the models.dev catalog (https://models.dev, MIT licence), an open
database of models and the list prices each provider publishes for them.

    python3 scripts/build_market.py                  # fetch models.dev, write both files
    python3 scripts/build_market.py --from api.json  # use a saved copy of the catalog

Only providers that serve models themselves are counted: the model makers,
the big clouds and GPU inference hosts. Routers, gateways, resellers and
flat-rate plans are left out. For closed models (Claude, GPT, Gemini, Grok)
only the maker and the major clouds count, because nobody else can serve the
real weights.

The deploy workflow runs this on every push and once an hour, so the prices on
tessel.cc follow the catalog without a commit.
"""
import argparse
import datetime
import hashlib
import json
import pathlib
import re
import statistics
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_JS = ROOT / 'assets/data/market.js'
OUT_JSON = ROOT / 'assets/data/market.json'
SOURCE_URL = 'https://models.dev/api.json'

# Providers that run inference themselves, with the name we show.
PROVIDERS = {
    'anthropic': 'Anthropic', 'openai': 'OpenAI', 'google': 'Google AI Studio',
    'google-vertex': 'Google Vertex AI', 'google-vertex-anthropic': 'Google Vertex AI',
    'amazon-bedrock': 'Amazon Bedrock', 'azure': 'Microsoft Azure', 'deepseek': 'DeepSeek',
    'moonshotai': 'Moonshot AI', 'zai': 'Z.AI', 'alibaba': 'Alibaba Cloud', 'mistral': 'Mistral AI',
    'xai': 'xAI', 'minimax': 'MiniMax', 'meta': 'Meta', 'xiaomi': 'Xiaomi', 'stepfun-ai': 'StepFun',
    'cohere': 'Cohere', 'togetherai': 'Together AI', 'fireworks-ai': 'Fireworks AI',
    'deepinfra': 'DeepInfra', 'groq': 'Groq', 'cerebras': 'Cerebras', 'sambanova': 'SambaNova',
    'nebius': 'Nebius', 'baseten': 'Baseten', 'novita-ai': 'Novita AI', 'siliconflow': 'SiliconFlow',
    'crusoe': 'Crusoe', 'chutes': 'Chutes', 'friendli': 'Friendli', 'wandb': 'CoreWeave',
    'digitalocean': 'DigitalOcean', 'scaleway': 'Scaleway', 'ovhcloud': 'OVHcloud', 'vultr': 'Vultr',
    'cloudflare-workers-ai': 'Cloudflare Workers AI', 'modal': 'Modal', 'wafer.ai': 'Wafer',
    'inference': 'Inference.net', 'io-net': 'IO.NET', 'tenstorrent': 'Tenstorrent',
    'inceptron': 'Inceptron', 'doubleword': 'Doubleword', 'ambient': 'Ambient', 'gmicloud': 'GMI Cloud',
    'huawei-maas': 'Huawei Cloud', 'volcengine': 'Volcengine', 'tencent-tokenhub': 'Tencent Cloud',
    'upstage': 'Upstage', 'hpc-ai': 'HPC-AI',
}
CLOUDS = {'amazon-bedrock', 'azure', 'google-vertex', 'google-vertex-anthropic'}

# The models on the site: [id, name, vendor glyph, maker's provider id, open weights, match keys].
# Match keys are normalised model ids (see norm); the first key that any provider lists wins.
MODELS = [
    ['anthropic/claude-sonnet-5.5', 'Claude Sonnet 5.5', 'anthropic', 'anthropic', False, ['claude-sonnet-5.5']],
    ['anthropic/claude-opus-5.5', 'Claude Opus 5.5', 'anthropic', 'anthropic', False, ['claude-opus-5.5']],
    ['anthropic/claude-haiku-5.5', 'Claude Haiku 5.5', 'anthropic', 'anthropic', False, ['claude-haiku-5.5']],
    ['openai/gpt-6.2-sol', 'GPT-6.2 Sol', 'openai', 'openai', False, ['gpt-6.2-sol']],
    ['google/gemini-4-hydrogen', 'Gemini 4 Hydrogen', 'google', 'google', False, ['gemini-4-hydrogen']],
    ['xai/grok-4.7', 'Grok 4.7', 'xai', 'xai', False, ['grok-4.7']],
    ['deepseek/deepseek-v4-pro', 'DeepSeek V4 Pro', 'deepseek', 'deepseek', True, ['deepseek-v4-pro']],
    ['deepseek/deepseek-v4.1-flash', 'DeepSeek V4.1 Flash', 'deepseek', 'deepseek', True, ['deepseek-v4.1-flash']],
    ['moonshot/kimi-k3', 'Kimi K3', 'kimi', 'moonshotai', True, ['kimi-k3']],
    ['moonshot/kimi-k3.1-pro', 'Kimi K3.1 Pro', 'kimi', 'moonshotai', True, ['kimi-k3.1-pro']],
    ['zai/glm-5.3', 'GLM 5.3', 'zai', 'zai', True, ['glm-5.3']],
    ['zai/glm-5.3-flash', 'GLM 5.3 Flash', 'zai', 'zai', True, ['glm-5.3-flash']],
    ['qwen/qwen3.8-27b', 'Qwen3.8 27B', 'qwen', 'alibaba', True, ['qwen3.8-27b']],
    ['minimax/minimax-m3', 'MiniMax M3', 'minimax', 'minimax', True, ['minimax-m3']],
    ['openai/gpt-oss-120b', 'gpt-oss-120b', 'openai', None, True, ['gpt-oss-120b']],
    ['google/gemma-4-31b', 'Gemma 4 31B', 'google', 'google', True, ['gemma-4-31b']],
]
# Shown on the landing page: the route board and the price table.
BOARD = ['zai/glm-5.3', 'deepseek/deepseek-v4-pro', 'moonshot/kimi-k3', 'minimax/minimax-m3']
TABLE = ['anthropic/claude-sonnet-5.5', 'openai/gpt-6.2-sol', 'google/gemini-4-hydrogen', 'xai/grok-4.7',
         'deepseek/deepseek-v4-pro', 'moonshot/kimi-k3', 'zai/glm-5.3', 'minimax/minimax-m3', 'qwen/qwen3.8-27b']

VENDOR_PREFIX = re.compile(r'^(?:(?:us|eu|apac|global|jp|au)\.)?(?:anthropic|meta|amazon|mistral|deepseek|qwen|openai|moonshot|moonshotai|zai|minimax|google|cohere|xai)\.')


def norm(model_id):
    s = model_id.lower().split('/')[-1]
    s = VENDOR_PREFIX.sub('', s)
    s = re.sub(r'[:@].*$', '', s)                      # bedrock ":0", vertex "@001"
    s = re.sub(r'[^a-z0-9.]+', '-', s).strip('-')
    s = re.sub(r'(?<!\d)(\d)-(\d)(?!\d)', r'\1.\2', s)  # claude-sonnet-5-5 -> 5.5
    for _ in range(2):
        s = re.sub(r'-(instruct|it|fp8|fp4|maas|turbo|tput|v\d+(\.\d+)?|20\d{6})$', '', s)
    return s


def fetch(src):
    if src:
        return json.loads(pathlib.Path(src).read_text())
    req = urllib.request.Request(SOURCE_URL, headers={'User-Agent': 'tessel-market-build/1.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def money(v):
    return float(f'{float(v):.6g}')


def build(cat):
    # every priced, text-out model of every counted provider, keyed by normalised id
    by_key, all_offers, live_providers = {}, 0, set()
    for pid, pname in PROVIDERS.items():
        prov = cat.get(pid) or {}
        for mid, m in (prov.get('models') or {}).items():
            cost = m.get('cost') or {}
            if not cost.get('input') or 'text' not in ((m.get('modalities') or {}).get('output') or ['text']):
                continue
            all_offers += 1
            live_providers.add(pname)
            k = norm(mid)
            cur = by_key.setdefault(k, {}).get(pid)
            if cur is None or cost['input'] < cur['in']:
                by_key[k][pid] = {
                    'in': money(cost['input']), 'out': money(cost.get('output') or 0),
                    'cache': money(cost['cache_read']) if cost.get('cache_read') else None,
                    'ctx': (m.get('limit') or {}).get('context'), 'released': m.get('release_date'),
                    'updated': m.get('last_updated'), 'model': mid,
                }

    models, missing = [], []
    for mid, name, glyph, maker, open_w, keys in MODELS:
        listing = next((by_key[k] for k in keys if k in by_key), None)
        if not listing:
            missing.append(mid)
            continue
        offers = {}
        for pid, o in listing.items():
            if not open_w and pid != maker and pid not in CLOUDS:
                continue  # closed weights: only the maker and the clouds can serve them
            pname = PROVIDERS[pid]
            if pname not in offers or o['in'] < offers[pname]['in']:
                offers[pname] = {'p': pname, 'id': pid, 'mid': o['model'], **{k: o[k] for k in ('in', 'out', 'cache', 'ctx')}}
        if not offers:
            missing.append(mid)
            continue
        off = listing.get(maker) if maker else None
        if maker == 'google' and not off:
            off = listing.get('google-vertex')
        official = {'p': PROVIDERS[maker], 'in': off['in'], 'out': off['out']} if off else None
        rows = sorted(offers.values(), key=lambda o: (o['in'], o['out'], o['id'] != maker, o['p']))
        eligible = [o for o in rows if not official or o['in'] <= official['in']]
        low = eligible[0] if eligible else rows[0]
        ctx = (off or {}).get('ctx') or max((o['ctx'] or 0) for o in rows) or None
        released = max((o.get('released') or '') for o in listing.values()) or None
        updated = max((o.get('updated') or '') for o in listing.values()) or None
        models.append({
            'id': mid, 'name': name, 'v': glyph, 'maker': PROVIDERS[maker] if maker else None,
            'open': open_w, 'ctx': ctx, 'released': released, 'updated': updated,
            'official': official, 'low': {'p': low['p'], 'in': low['in'], 'out': low['out']},
            # pid: the provider's models.dev id, mid: the model id in that provider's own API
            'offers': [{('pid' if k == 'id' else k): v for k, v in o.items() if v is not None} for o in rows],
        })

    have = {m['id'] for m in models}
    lows = sorted(m['low']['in'] for m in models)
    data = {
        'source': {'name': 'models.dev', 'url': 'https://models.dev', 'licence': 'MIT, Copyright (c) 2025 models.dev, see assets/data/models-dev-LICENSE.txt'},
        'models': models,
        'board': [i for i in BOARD if i in have],
        'table': [i for i in TABLE if i in have],
        'totals': {
            'providers': len(live_providers), 'offers': all_offers,
            'models': len(models), 'providers_shown': len({o['p'] for m in models for o in m['offers']}),
            'offers_shown': sum(len(m['offers']) for m in models),
            'median_low': lows[len(lows) // 2] if lows else None,
        },
    }
    data['hash'] = hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()[:12]
    data['fetched'] = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    return data, missing


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--from', dest='src', help='read the catalog from a saved api.json')
    args = ap.parse_args()
    data, missing = build(fetch(args.src))
    if len(data['models']) < 6:
        raise SystemExit(f'only {len(data["models"])} models found; keeping the old files')
    OUT_JS.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(data, separators=(',', ':'), ensure_ascii=True)
    OUT_JSON.write_text(json.dumps(data, indent=1, ensure_ascii=True) + '\n')
    OUT_JS.write_text('/* Generated by scripts/build_market.py from models.dev (MIT). Do not edit. */\n'
                      'window.TESSEL_MARKET=' + body + ';\n')
    t = data['totals']
    print(f"{t['models']} models, {t['offers_shown']} offers from {t['providers_shown']} providers "
          f"(catalog: {t['offers']} offers, {t['providers']} providers) · {data['fetched']}")
    if missing:
        print('not found:', ', '.join(missing), file=sys.stderr)


if __name__ == '__main__':
    main()
