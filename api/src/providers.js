// Providers the gateway can call with a user's own key (BYOK).
//
// Every entry speaks the OpenAI Chat Completions API and takes the key as
// "Authorization: Bearer <key>". Base URLs are fixed here, never read from
// data or requests, so a user's key only ever goes to its own provider.
//
// Sources: the "api" field of each provider in the models.dev catalog, or the
// provider's own documentation for its OpenAI-compatible endpoint (marked docs).
// Not supported yet, because they need more than one key or a per-account URL:
// Amazon Bedrock, Microsoft Azure, Google Vertex AI, Cloudflare Workers AI, Modal.

import { isLoopback } from './util.js';

export const PROVIDERS = {
  anthropic: { name: 'Anthropic', base: 'https://api.anthropic.com/v1' }, // docs: OpenAI SDK compatibility
  openai: { name: 'OpenAI', base: 'https://api.openai.com/v1' }, // docs
  google: { name: 'Google AI Studio', base: 'https://generativelanguage.googleapis.com/v1beta/openai' }, // docs
  xai: { name: 'xAI', base: 'https://api.x.ai/v1' }, // docs
  deepseek: { name: 'DeepSeek', base: 'https://api.deepseek.com' },
  moonshotai: { name: 'Moonshot AI', base: 'https://api.moonshot.ai/v1' },
  zai: { name: 'Z.AI', base: 'https://api.z.ai/api/paas/v4' },
  minimax: { name: 'MiniMax', base: 'https://api.minimax.io/v1' }, // docs
  alibaba: { name: 'Alibaba Cloud', base: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1' },
  mistral: { name: 'Mistral AI', base: 'https://api.mistral.ai/v1' }, // docs
  deepinfra: { name: 'DeepInfra', base: 'https://api.deepinfra.com/v1/openai' }, // docs
  togetherai: { name: 'Together AI', base: 'https://api.together.xyz/v1' }, // docs
  'fireworks-ai': { name: 'Fireworks AI', base: 'https://api.fireworks.ai/inference/v1' },
  groq: { name: 'Groq', base: 'https://api.groq.com/openai/v1' }, // docs
  cerebras: { name: 'Cerebras', base: 'https://api.cerebras.ai/v1' }, // docs
  sambanova: { name: 'SambaNova', base: 'https://api.sambanova.ai/v1' },
  nebius: { name: 'Nebius', base: 'https://api.tokenfactory.nebius.com/v1' },
  baseten: { name: 'Baseten', base: 'https://inference.baseten.co/v1' },
  'novita-ai': { name: 'Novita AI', base: 'https://api.novita.ai/openai' },
  siliconflow: { name: 'SiliconFlow', base: 'https://api.siliconflow.com/v1' },
  crusoe: { name: 'Crusoe', base: 'https://api.inference.crusoecloud.com/v1' },
  chutes: { name: 'Chutes', base: 'https://llm.chutes.ai/v1' },
  friendli: { name: 'Friendli', base: 'https://api.friendli.ai/serverless/v1' },
  wandb: { name: 'CoreWeave', base: 'https://api.inference.wandb.ai/v1' },
  digitalocean: { name: 'DigitalOcean', base: 'https://inference.do-ai.run/v1' },
  scaleway: { name: 'Scaleway', base: 'https://api.scaleway.ai/v1' },
  ovhcloud: { name: 'OVHcloud', base: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1' },
  vultr: { name: 'Vultr', base: 'https://api.vultrinference.com/v1' },
  'wafer.ai': { name: 'Wafer', base: 'https://pass.wafer.ai/v1' },
  'io-net': { name: 'IO.NET', base: 'https://api.intelligence.io.solutions/api/v1' },
  tenstorrent: { name: 'Tenstorrent', base: 'https://console.tenstorrent.com/v1' },
  inceptron: { name: 'Inceptron', base: 'https://api.inceptron.io/v1' },
  doubleword: { name: 'Doubleword', base: 'https://api.doubleword.ai/v1' },
  ambient: { name: 'Ambient', base: 'https://api.ambient.xyz/v1' },
  gmicloud: { name: 'GMI Cloud', base: 'https://api.gmi-serving.com/v1' },
  'huawei-maas': { name: 'Huawei Cloud', base: 'https://api.modelarts-maas.com/openai/v1' },
  'tencent-tokenhub': { name: 'Tencent Cloud', base: 'https://tokenhub.tencentmaas.com/v1' },
  'hpc-ai': { name: 'HPC-AI', base: 'https://api.hpc-ai.com/inference/v1' },
};

// The test suite adds two local mock providers through DEV_PROVIDER_URL. Only
// a loopback URL is accepted, so this can never point real keys elsewhere.
const MOCKS = { mock: ['Mock provider A', '/a'], 'mock-b': ['Mock provider B', '/b'] };

export function provider(env, id) {
  if (MOCKS[id] && isLoopback(env.DEV_PROVIDER_URL)) return { name: MOCKS[id][0], base: env.DEV_PROVIDER_URL.replace(/\/$/, '') + MOCKS[id][1] };
  return Object.prototype.hasOwnProperty.call(PROVIDERS, id) ? PROVIDERS[id] : null;
}

export function providerIds(env) {
  return [...Object.keys(PROVIDERS), ...(isLoopback(env.DEV_PROVIDER_URL) ? Object.keys(MOCKS) : [])];
}
