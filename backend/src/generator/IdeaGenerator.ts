import { AppIdea, APIMetadata } from '../types';
import axios from 'axios';

export interface IdeaGeneratorConfig {
  ollamaUrl?: string;
  ollamaModel?: string;
  timeout?: number;
}

export class IdeaGenerator {
  private ollamaUrl: string;
  private ollamaModel: string;
  private timeout: number;

  constructor(config: IdeaGeneratorConfig | boolean = {}) {
    const cfg: IdeaGeneratorConfig = typeof config === 'boolean' ? {} : config;
    this.ollamaUrl = cfg.ollamaUrl || process.env.OLLAMA_URL || 'http://localhost:11434';
    this.ollamaModel = cfg.ollamaModel || process.env.OLLAMA_MODEL || 'llama3';
    this.timeout = cfg.timeout || 30000;
  }

  async generateIdea(apis: APIMetadata[], _problemStatement?: string): Promise<AppIdea> {
    try {
      return await this.generateGenesisIdea(apis);
    } catch {
      return this.generateSmartProductIdea(apis);
    }
  }

  async generateGenesisIdea(apis: APIMetadata[]): Promise<AppIdea> {
    try {
      const prompt = this.buildGenesisOllamaPrompt(apis);
      const response = await axios.post(
        `${this.ollamaUrl}/api/generate`,
        {
          model: this.ollamaModel,
          prompt,
          stream: false,
          format: 'json'
        },
        { timeout: this.timeout }
      );

      if (response.data && response.data.response) {
        const parsed = JSON.parse(response.data.response);
        return this.formatParsedIdea(parsed, apis);
      }
      return this.generateSmartProductIdea(apis);
    } catch {
      return this.generateSmartProductIdea(apis);
    }
  }

  private buildGenesisOllamaPrompt(apis: APIMetadata[]): string {
    const apiDetails = apis.map(a => `- ${a.name}: ${a.description || 'useful utility'}`).join('\n');

    return `You are an elite product manager and startup founder.
Create an innovative, practical consumer or B2B web application combining these APIs:
${apiDetails}

CRITICAL INSTRUCTIONS:
1. NEVER describe API plumbing in the description. Do NOT write "this app connects API A with API B".
2. Explain the real-world user problem: who uses it, what friction they solve, and what outcome they achieve.
3. For marketGap: NEVER say "no other tool combines these APIs". Explain a specific missing workflow capability, manual overhead, or latency bottleneck in current market solutions.

Respond ONLY with valid JSON:
{
  "appName": "Punchy Startup Name",
  "description": "2-3 crisp sentences detailing real user workflow and practical outcome.",
  "viabilityScore": 8.8,
  "marketGap": "Specific explanation of manual bottlenecks or fragmentation in current apps.",
  "feasibility": "High: leverages lightweight REST requests with fast client-side rendering.",
  "rationale": "Strategic business workflow synergy created by uniting these capabilities.",
  "features": [
    "High impact automated feature 1",
    "High impact automated feature 2",
    "High impact automated feature 3"
  ]
}`;
  }

  private formatParsedIdea(data: any, apis: APIMetadata[]): AppIdea {
    return {
      appName: data.appName || data.title || `${apis[0]?.name.replace(/\s+API/gi, '') || 'Nexus'}Flow`,
      description: data.description || 'an intelligent workflow platform streamlining real-world digital tasks.',
      rationale: data.rationale || 'integrates disparate tools into a single frictionless operating environment.',
      features: Array.isArray(data.features) && data.features.length > 0
        ? data.features
        : [
          'automated status and data cross-verification engine',
          'proactive event scheduling and deadline alerting',
          'unified analytics interface for fast operational decisions'
        ],
      apis,
      viabilityScore: typeof data.viabilityScore === 'number' ? data.viabilityScore : 8.9,
      marketGap: data.marketGap && !data.marketGap.includes('No single platform combines')
        ? data.marketGap
        : 'existing solutions require manual coordination across siloed platforms without cross-system context awareness.',
      feasibility: data.feasibility || 'high: minimal payload overhead with fast asynchronous processing.',
      selectedApis: apis.map(a => a.name)
    };
  }

  // ─── Smart deterministic product designer ─────────────────────────
  // Generates truly unique descriptions for every API combination
  // by analyzing each API's name, category, and description.
  generateSmartProductIdea(apis: APIMetadata[]): AppIdea {
    const clean = (s: string) => (s || '').replace(/\s*(API|Service|Platform|SDK)\s*/gi, '').trim();
    const names = apis.map(a => clean(a.name) || 'Utility');
    const cats  = apis.map(a => (a.category || 'utility').toLowerCase());
    const descs = apis.map(a => a.description || a.name || 'general purpose service');

    const primary   = names[0];
    const secondary = names[1] || names[0];
    const tertiary  = names[2] || names[1] || names[0];

    // ── Build a creative app name from actual API names ──
    const suffixes = ['Hub', 'Sync', 'Flow', 'Desk', 'Pulse', 'Link', 'Bridge', 'Pilot', 'Engine', 'Core', 'Ops', 'Shield', 'Lens', 'Grid', 'Stack', 'Forge', 'Gate', 'Loop'];
    const hash = names.join('').split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
    const suffix = suffixes[hash % suffixes.length];
    const appName = `${primary.split(' ')[0]}${suffix}`;

    // ── Analyse what each API actually does ──
    const capabilityFragments = apis.map((_api, i) => {
      const d = descs[i].toLowerCase();
      const n = names[i];
      if (d.includes('weather') || cats[i] === 'weather') return `real-time weather and atmospheric conditions from ${n}`;
      if (d.includes('map') || d.includes('geo') || d.includes('location') || cats[i] === 'maps') return `geolocation and mapping intelligence from ${n}`;
      if (d.includes('news') || cats[i] === 'news') return `current news and media feeds from ${n}`;
      if (d.includes('music') || d.includes('audio') || cats[i] === 'music') return `music and audio content discovery from ${n}`;
      if (d.includes('finance') || d.includes('stock') || d.includes('crypto') || d.includes('currency') || cats[i] === 'finance') return `financial data and market intelligence from ${n}`;
      if (d.includes('food') || d.includes('recipe') || d.includes('nutrition') || cats[i] === 'food') return `food, recipe, and nutrition data from ${n}`;
      if (d.includes('sport') || cats[i] === 'sports') return `live sports data and statistics from ${n}`;
      if (d.includes('social') || cats[i] === 'social') return `social engagement and community features from ${n}`;
      if (d.includes('image') || d.includes('photo') || cats[i] === 'images') return `image processing and visual content from ${n}`;
      if (d.includes('translate') || d.includes('language') || cats[i] === 'language') return `language translation and text processing from ${n}`;
      if (d.includes('email') || d.includes('sms') || d.includes('message') || cats[i] === 'communication') return `messaging and communication services from ${n}`;
      if (d.includes('random') || d.includes('joke') || d.includes('fun') || d.includes('quote') || cats[i] === 'entertainment') return `entertainment and dynamic content from ${n}`;
      if (d.includes('health') || d.includes('fitness') || cats[i] === 'health') return `health metrics and wellness tracking from ${n}`;
      if (d.includes('government') || d.includes('aadhaar') || d.includes('pan') || cats[i] === 'government') return `government records and verification from ${n}`;
      if (d.includes('animal') || d.includes('dog') || d.includes('cat') || cats[i] === 'animals') return `animal and pet-related content from ${n}`;
      if (d.includes('space') || d.includes('nasa') || d.includes('astro') || cats[i] === 'science') return `space and scientific data from ${n}`;
      if (d.includes('movie') || d.includes('tv') || d.includes('film')) return `movie and entertainment metadata from ${n}`;
      if (d.includes('trivia') || d.includes('quiz') || d.includes('game') || cats[i] === 'gaming') return `gaming and interactive quiz content from ${n}`;
      // Generic but still uses the actual API description
      return `${descs[i].split('.')[0].toLowerCase()} from ${n}`;
    });

    const capList = capabilityFragments.join(', ');
    const apiNameList = names.join(', ');

    // ── Generate description that explains what end-users actually get ──
    const userTypes = ['small business owners', 'marketing teams', 'freelancers', 'product managers', 'developers', 'content creators', 'operations teams', 'startup founders', 'students and researchers', 'e-commerce sellers'];
    const userType = userTypes[hash % userTypes.length];

    const description = `${appName} is built for ${userType} who need a single dashboard combining ${capList}. Instead of switching between ${apis.length} separate tools, users get automated cross-source insights, actionable alerts, and a unified workflow that saves hours of manual coordination every week.`;

    // ── Generate a unique market gap based on what these APIs do ──
    const gapPatterns = [
      `Existing solutions force users to manually check ${names[0]} data on one screen and cross-reference ${secondary} results on another, with no automated correlation or alerting between them.`,
      `Current tools for ${cats[0]} and ${cats[1] || cats[0]} workflows operate in complete isolation — there is no product that automatically triggers ${secondary}-based actions when ${primary} conditions change.`,
      `Professionals today waste 3-5 hours per week copying data from ${primary} into ${secondary} workflows because no unified platform automates the handoff between these distinct data sources.`,
      `The market lacks a single interface that combines ${capabilityFragments[0]} with ${capabilityFragments[1] || capabilityFragments[0]}, forcing users into error-prone manual processes with delayed decision-making.`,
    ];
    const marketGap = gapPatterns[hash % gapPatterns.length];

    // ── Generate unique rationale ──
    const rationale = `${primary} provides ${capabilityFragments[0]}, while ${secondary} adds ${capabilityFragments[1] || capabilityFragments[0]}${apis.length >= 3 ? `, and ${tertiary} contributes ${capabilityFragments[2] || capabilityFragments[0]}` : ''}. This ${apis.length === 1 ? 'focused integration' : 'strategic combination'} creates a product that automates what users currently do manually across ${apis.length} disconnected platforms.`;

    // ── Generate unique features using actual API capabilities ──
    const featureTemplates = [
      `Live ${primary} data feed with automatic ${secondary} cross-validation`,
      `Smart alerts when ${primary} conditions trigger ${secondary} thresholds`,
      `Unified dashboard showing ${apiNameList} data in a single real-time view`,
      `One-click export of correlated ${primary}-${secondary} reports`,
      `Automated ${cats[0]} anomaly detection powered by ${primary} signals`,
      `Historical trend analysis combining ${primary} and ${secondary} datasets`,
      `Custom rule engine: "When ${primary} changes, auto-update ${secondary}"`,
    ];
    const features = [
      featureTemplates[hash % featureTemplates.length],
      featureTemplates[(hash + 3) % featureTemplates.length],
      featureTemplates[(hash + 5) % featureTemplates.length],
    ];

    // ── Viability score varies by how many APIs are combined ──
    const baseScore = 7.5 + (apis.length * 0.4) + ((hash % 10) / 10);
    const viabilityScore = Math.round(Math.min(baseScore, 9.8) * 10) / 10;

    // ── Feasibility based on API auth complexity ──
    const hasOAuth = apis.some(a => a.authType === 'oauth');
    const hasApiKey = apis.some(a => a.authType === 'apikey');
    const feasibility = hasOAuth
      ? `Medium: requires OAuth token management for ${apis.filter(a => a.authType === 'oauth').map(a => clean(a.name)).join(', ')}, but all other endpoints are lightweight REST.`
      : hasApiKey
        ? `High: API key authentication with standard REST calls. Estimated MVP in 2-3 weeks.`
        : `Very High: all APIs are open/unauthenticated with fast JSON responses. MVP achievable in 1-2 weeks.`;

    return {
      appName,
      description,
      rationale,
      features,
      apis,
      viabilityScore,
      marketGap,
      feasibility,
      selectedApis: apis.map(a => a.name),
    };
  }
}