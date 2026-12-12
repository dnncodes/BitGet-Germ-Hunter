export interface GoldenAsset {
  id: string;
  asset_name: string;
  ticker: string;
  asset_class: 'AI_EQUITY' | 'NEO_CLOUD' | 'QUANTUM_COMPUTING' | 'AI_INFRASTRUCTURE' | 'VOICE_AI';
  exchange: string;
  current_price: number;
  market_cap_billions: number;
  enterprise_value_billions: number;
  ttm_revenue_millions: number;
  revenue_growth_yoy_pct: number;
  gross_margin_pct: number;
  ps_ratio: number;
  pe_ratio: number | string;
  forward_pe: number | string;
  ev_to_revenue: number;
  institutional_sentiment_score: number; // 0 to 100
  institutional_flow_trend: 'ACCUMULATION' | 'STRONG_INFLOW' | 'ROTATION_IN' | 'EXPANDING_POSITION';
  comparable_to_soundhound: boolean;
  soundhound_similarity_thesis?: string;
  analyst_rating: 'STRONG_BUY' | 'BUY' | 'ACCUMULATE';
  target_price_base: number;
  target_price_bull: number;
  asymmetric_upside_pct: number;
  institution_ownership_pct: number;
  short_interest_pct: number;
  QUALITATIVE_ANALYSIS: {
    core_thesis: string;
    moat_and_patents: string;
    enterprise_customers: string[];
    upcoming_catalysts_60_days: string[];
    wall_street_sentiment: string;
    key_risks: string;
  };
  QUANTITATIVE_ANALYSIS: {
    technical_setups: {
      trend: string;
      support_level: number;
      resistance_level: number;
      rsi_14d: number;
      volume_surge_indicator: string;
    };
    financial_health: {
      cash_and_equivalents_millions: number;
      debt_millions: number;
      runway_months: string;
      fcf_status: string;
    };
    smart_money_signals: string[];
    valuation_multiples: {
      trailing_pe: string;
      forward_pe: string;
      ev_sales: string;
      peg_ratio: string;
      institutional_conviction_tier: 'TIER_1_ALPHA' | 'HIGH_GROWTH_SATELLITE' | 'INSTITUTIONAL_CORE';
    };
  };
  ECONOMIC_REASONING: {
    why_now: string;
    position_sizing: string;
    risk_reward_ratio: string;
  };
  ACTION_PLAN: {
    recommended_entry_zone: string;
    stop_loss_level: number;
    take_profit_stage_1: number;
    take_profit_stage_2: number;
  };
  audit_score: number;
}

export const GOLDEN_ASSETS_DATABASE: GoldenAsset[] = [
  {
    id: 'asset-soun-01',
    asset_name: 'SoundHound AI, Inc.',
    ticker: 'SOUN',
    asset_class: 'VOICE_AI',
    exchange: 'NASDAQ',
    current_price: 9.85,
    market_cap_billions: 3.42,
    enterprise_value_billions: 3.25,
    ttm_revenue_millions: 82.4,
    revenue_growth_yoy_pct: 89.0,
    gross_margin_pct: 64.2,
    ps_ratio: 39.4,
    pe_ratio: 'N/A (Hypergrowth R&D)',
    forward_pe: 42.5,
    ev_to_revenue: 39.4,
    institutional_sentiment_score: 94,
    institutional_flow_trend: 'STRONG_INFLOW',
    comparable_to_soundhound: true,
    soundhound_similarity_thesis: 'Benchmark Reference: Sovereign conversational voice engine scaling across auto, restaurant drive-thrus, and edge IoT devices with 300+ patents.',
    analyst_rating: 'STRONG_BUY',
    target_price_base: 14.50,
    target_price_bull: 22.00,
    asymmetric_upside_pct: 123.3,
    institution_ownership_pct: 38.5,
    short_interest_pct: 18.2,
    QUALITATIVE_ANALYSIS: {
      core_thesis: 'The undisputed sovereign leader in enterprise conversational voice AI and speech-to-meaning neural synthesis. Transitioning from automotive in-cabin assistant dominance to multi-billion restaurant drive-thru & voice ordering automation.',
      moat_and_patents: '300+ granted and pending patents covering Speech-to-Meaning and Deep Meaning Understanding engines that process grammar and speech simultaneously, cutting latency under 200ms.',
      enterprise_customers: [
        'Stellantis & Hyundai Group (Automotive)',
        'Jersey Mike’s, White Castle, Church’s Texas Chicken (Drive-thru AI)',
        'Oracle MICROS Simphony Integration Ecosystem'
      ],
      upcoming_catalysts_60_days: [
        'Enterprise rollouts across 10,000+ fast-casual drive-thru locations nationwide',
        'Amelia AI acquisition synergies realizing Q1 ARR surge towards $150M run-rate',
        'NVIDIA Inception partner ecosystem joint automotive generative voice integrations'
      ],
      wall_street_sentiment: 'Tier-1 investment banks (Wedbush, Cantor Fitzgerald, HC Wainwright) targeting double-digit multiples as Voice AI unit economics scale toward positive EBITDA.',
      key_risks: 'Execution drag from Amelia consolidation and competition from big tech cloud speech APIs.'
    },
    QUANTITATIVE_ANALYSIS: {
      technical_setups: {
        trend: 'Bullish Ascending Triangle with Stage 2 Breakout consolidation above $8.80 support',
        support_level: 8.50,
        resistance_level: 10.40,
        rsi_14d: 58.4,
        volume_surge_indicator: 'Institutional accumulation blocks (>3x 30d avg volume on green closes)'
      },
      financial_health: {
        cash_and_equivalents_millions: 215.0,
        debt_millions: 28.0,
        runway_months: '36+ months at current burn profile',
        fcf_status: 'EBITDA breakeven targeted by end of FY2025'
      },
      smart_money_signals: [
        'NVIDIA direct equity investment endorsement and joint co-marketing',
        'Institutional block purchases up 42% QoQ across top tech hedge funds',
        'High short float (18.2%) creates asymmetric short squeeze velocity above $10.50'
      ],
      valuation_multiples: {
        trailing_pe: 'N/A (Pre-GAAP Profit)',
        forward_pe: '42.5x (FY26 Run-rate)',
        ev_sales: '39.4x',
        peg_ratio: '0.48 (Hyper-growth adjusted)',
        institutional_conviction_tier: 'TIER_1_ALPHA'
      }
    },
    ECONOMIC_REASONING: {
      why_now: 'Voice is the next user-interface paradigm for autonomous agents. SoundHound possesses the largest proprietary dataset of acoustic domain dialogues in auto & QSR.',
      position_sizing: '3.0% to 5.0% core satellite portfolio allocation in high-growth AI equity bucket.',
      risk_reward_ratio: '3.8:1 (Upside target $22.00 vs Stop $7.40)'
    },
    ACTION_PLAN: {
      recommended_entry_zone: '$9.00 - $9.80',
      stop_loss_level: 7.40,
      take_profit_stage_1: 14.50,
      take_profit_stage_2: 22.00
    },
    audit_score: 95
  },
  {
    id: 'asset-pltr-02',
    asset_name: 'Palantir Technologies Inc.',
    ticker: 'PLTR',
    asset_class: 'AI_EQUITY',
    exchange: 'NYSE',
    current_price: 64.20,
    market_cap_billions: 148.5,
    enterprise_value_billions: 143.8,
    ttm_revenue_millions: 2790.0,
    revenue_growth_yoy_pct: 30.0,
    gross_margin_pct: 82.5,
    ps_ratio: 51.5,
    pe_ratio: 118.2,
    forward_pe: 68.4,
    ev_to_revenue: 51.5,
    institutional_sentiment_score: 98,
    institutional_flow_trend: 'STRONG_INFLOW',
    comparable_to_soundhound: true,
    soundhound_similarity_thesis: 'Comparable high-conviction AI pure-play: Enterprise AI Operating System (AIP) achieving unprecedented ontology-grounded enterprise deployment velocity.',
    analyst_rating: 'STRONG_BUY',
    target_price_base: 78.00,
    target_price_bull: 105.00,
    asymmetric_upside_pct: 63.5,
    institution_ownership_pct: 46.2,
    short_interest_pct: 4.1,
    QUALITATIVE_ANALYSIS: {
      core_thesis: 'The enterprise operating system of the generative AI era. Palantir’s Artificial Intelligence Platform (AIP) creates an ontology layer between enterprise data lakes and LLMs, eliminating hallucinations and enabling real-time agentic workflow execution.',
      moat_and_patents: 'Ontology platform architecture and IL6/DoD security clearance moats that take competitors years to certify. Unmatched customer stickiness with net dollar retention over 118%.',
      enterprise_customers: [
        'US Department of Defense (TITAN, Maven Smart System)',
        'BP, Airbus, Panasonic Energy, Cleveland Clinic',
        'Over 300+ Fortune 500 enterprises on AIP Bootcamps'
      ],
      upcoming_catalysts_60_days: [
        'S&P 500 inclusion institutional index fund mandatory allocation inflows',
        'US Defense budget modernization allocation surge for AI-driven command nodes',
        'Expansion of AIP Bootcamps converting pilot contracts to $10M+ annual recurring deals'
      ],
      wall_street_sentiment: 'Unanimous recognition from Bank of America, Morgan Stanley, and Wedbush as the defining software beneficiary of the AI cycle.',
      key_risks: 'Premium valuation multiple leaves low tolerance for top-line quarterly deceleration.'
    },
    QUANTITATIVE_ANALYSIS: {
      technical_setups: {
        trend: 'Institutional mega-trend markup with flawless 50-day EMA support test at $58.00',
        support_level: 58.00,
        resistance_level: 69.50,
        rsi_14d: 64.2,
        volume_surge_indicator: 'Consistent accumulation volume on weekly breakouts with minimal pullbacks'
      },
      financial_health: {
        cash_and_equivalents_millions: 4600.0,
        debt_millions: 0.0,
        runway_months: 'Infinite (Zero debt, massive FCF generation)',
        fcf_status: 'Free cash flow margin exceeding 35% of revenue'
      },
      smart_money_signals: [
        'Zero long-term debt and $4.6B in pure liquid cash reserves',
        'GAAP profitability sustained for 8 consecutive quarters',
        'Institutional ownership increasing by 8.4% over past two quarters'
      ],
      valuation_multiples: {
        trailing_pe: '118.2x (GAAP)',
        forward_pe: '68.4x',
        ev_sales: '51.5x',
        peg_ratio: '1.45 (Quality compounder premium)',
        institutional_conviction_tier: 'INSTITUTIONAL_CORE'
      }
    },
    ECONOMIC_REASONING: {
      why_now: 'Enterprises have moved from LLM toy experimentation to mission-critical operational deployment, where Palantir is the only enterprise-ready platform.',
      position_sizing: '5.0% to 8.0% core anchor allocation in technology portfolio.',
      risk_reward_ratio: '3.1:1 (Upside target $105.00 vs Stop $51.00)'
    },
    ACTION_PLAN: {
      recommended_entry_zone: '$60.00 - $64.00',
      stop_loss_level: 51.00,
      take_profit_stage_1: 78.00,
      take_profit_stage_2: 105.00
    },
    audit_score: 98
  },
  {
    id: 'asset-nbis-03',
    asset_name: 'Nebius Group N.V.',
    ticker: 'NBIS',
    asset_class: 'NEO_CLOUD',
    exchange: 'NASDAQ',
    current_price: 28.50,
    market_cap_billions: 6.20,
    enterprise_value_billions: 4.10,
    ttm_revenue_millions: 180.0,
    revenue_growth_yoy_pct: 145.0,
    gross_margin_pct: 58.0,
    ps_ratio: 22.7,
    pe_ratio: 'N/A (Capex Buildout)',
    forward_pe: 24.8,
    ev_to_revenue: 22.7,
    institutional_sentiment_score: 91,
    institutional_flow_trend: 'ROTATION_IN',
    comparable_to_soundhound: true,
    soundhound_similarity_thesis: 'Comparable high-beta AI infrastructure pure-play: Neo-Cloud NVIDIA preferred partner with sovereign GPU supercomputing clusters in Europe and US.',
    analyst_rating: 'STRONG_BUY',
    target_price_base: 45.00,
    target_price_bull: 65.00,
    asymmetric_upside_pct: 128.1,
    institution_ownership_pct: 62.5,
    short_interest_pct: 8.5,
    QUALITATIVE_ANALYSIS: {
      core_thesis: 'The premier AI-native Neo-Cloud pure play. Re-emerged with over $2B in pristine cash, zero legacy debt, and a high-efficiency proprietary cloud stack designed ground-up for NVIDIA H100, H200, and Blackwell B200 GPU superclusters.',
      moat_and_patents: 'Full-stack proprietary cloud orchestration layer (IaaS + PaaS) with energy-efficient Finnish & Parisian datacenter clusters achieving industry-leading PUE < 1.1.',
      enterprise_customers: [
        'Leading European and US frontier AI labs',
        'Autonomous vehicle computer vision simulation teams',
        'Enterprise generative AI fine-tuning platforms'
      ],
      upcoming_catalysts_60_days: [
        'Energization of new 100MW+ high-density AI clusters in Europe and US',
        'First commercial deliveries of NVIDIA Blackwell B200 infrastructure',
        'Q1 earnings demonstrating hyper-growth ARR trajectory towards $500M+ run rate'
      ],
      wall_street_sentiment: 'Wall Street views Nebius as a direct institutional alternative to CoreWeave at a significant structural valuation discount.',
      key_risks: 'Aggressive GPU capital expenditures and potential pricing pressure from hyperscalers.'
    },
    QUANTITATIVE_ANALYSIS: {
      technical_setups: {
        trend: 'Post-listing accumulation base consolidation between $24.00 and $29.00',
        support_level: 23.80,
        resistance_level: 31.00,
        rsi_14d: 52.1,
        volume_surge_indicator: 'Heavy institutional cross-trade accumulation blocks without retail chasing'
      },
      financial_health: {
        cash_and_equivalents_millions: 2100.0,
        debt_millions: 0.0,
        runway_months: '48+ months fully funded for multi-gigawatt buildouts',
        fcf_status: 'Transitioning to massive positive operating cash flow as GPU clusters energize'
      },
      smart_money_signals: [
        '$2.1 Billion in pure net cash provides immense downside protection (Cash represents >35% of market cap)',
        'Preferred Tier-1 direct hardware allocations from NVIDIA',
        'High institutional float lockup with long-term sovereign wealth capital'
      ],
      valuation_multiples: {
        trailing_pe: 'N/A (Infra Deployment)',
        forward_pe: '24.8x (FY26 Run-rate)',
        ev_sales: '22.7x',
        peg_ratio: '0.35 (Hyper-growth discounted)',
        institutional_conviction_tier: 'TIER_1_ALPHA'
      }
    },
    ECONOMIC_REASONING: {
      why_now: 'Frontier AI models require specialized Neo-Clouds rather than legacy AWS/Azure general compute. Nebius offers the lowest latency and highest throughput per dollar.',
      position_sizing: '3.5% to 6.0% asymmetric growth allocation.',
      risk_reward_ratio: '4.2:1 (Upside target $65.00 vs Stop $20.00)'
    },
    ACTION_PLAN: {
      recommended_entry_zone: '$25.50 - $28.50',
      stop_loss_level: 20.00,
      take_profit_stage_1: 45.00,
      take_profit_stage_2: 65.00
    },
    audit_score: 94
  },
  {
    id: 'asset-ionq-04',
    asset_name: 'IonQ, Inc.',
    ticker: 'IONQ',
    asset_class: 'QUANTUM_COMPUTING',
    exchange: 'NYSE',
    current_price: 31.20,
    market_cap_billions: 7.15,
    enterprise_value_billions: 6.75,
    ttm_revenue_millions: 42.0,
    revenue_growth_yoy_pct: 102.0,
    gross_margin_pct: 52.4,
    ps_ratio: 160.0,
    pe_ratio: 'N/A (Quantum Frontier)',
    forward_pe: 'N/A (Pre-EBITDA)',
    ev_to_revenue: 160.0,
    institutional_sentiment_score: 88,
    institutional_flow_trend: 'ACCUMULATION',
    comparable_to_soundhound: true,
    soundhound_similarity_thesis: 'Comparable high-conviction deep-tech hardware/software moonshot: Trapped-ion quantum computing scaling quantum algorithmic intelligence.',
    analyst_rating: 'BUY',
    target_price_base: 45.00,
    target_price_bull: 70.00,
    asymmetric_upside_pct: 124.4,
    institution_ownership_pct: 44.2,
    short_interest_pct: 22.8,
    QUALITATIVE_ANALYSIS: {
      core_thesis: 'Commercial leader in trapped-ion quantum computing hardware and quantum-classical hybrid algorithms. Achieved #AQ 36 algorithmic qubit milestone well ahead of roadmap, demonstrating enterprise quantum advantage for complex AI optimization.',
      moat_and_patents: 'Barium ion trap technology operating at room temperature with superior gate fidelity (99.9%) and all-to-all qubit connectivity, bypassing cryogenic refrigeration bottlenecks.',
      enterprise_customers: [
        'US Air Force Research Lab ($54.5M contract)',
        'Amazon Braket, Microsoft Azure Quantum, Google Cloud',
        'Airbus, Hyundai Motor Company, AstraZeneca (Quantum Chemistry)'
      ],
      upcoming_catalysts_60_days: [
        'Demonstration of #AQ 64 (Algorithmic Qubits) utilizing barium ion systems',
        'Announcement of national defense quantum networking pilot deployments',
        'Conversion of pipeline bookings into recognized high-margin software revenue'
      ],
      wall_street_sentiment: 'Benchmark, Craig-Hallum, and Needham rate IONQ as the undisputed pure-play quantum winner with the strongest commercial revenue execution.',
      key_risks: 'High valuation multiple relative to current revenues and technical timeline uncertainty for fault-tolerant error correction.'
    },
    QUANTITATIVE_ANALYSIS: {
      technical_setups: {
        trend: 'High-momentum continuation rally following historic contract booking announcements',
        support_level: 26.50,
        resistance_level: 35.00,
        rsi_14d: 63.5,
        volume_surge_indicator: 'Major retail & institutional short-squeeze volume spikes'
      },
      financial_health: {
        cash_and_equivalents_millions: 385.0,
        debt_millions: 12.0,
        runway_months: '30+ months runway at current R&D velocity',
        fcf_status: 'Pre-FCF positive, backed by accelerating government contract pipeline'
      },
      smart_money_signals: [
        'Record $100M+ in cumulative annual contract bookings and backlog',
        'Over 22% short interest provides explosive mechanical squeeze fuel',
        'All-to-all gate architecture eliminates the heavy error overhead of superconducting qubits'
      ],
      valuation_multiples: {
        trailing_pe: 'N/A (Early Commercialization)',
        forward_pe: 'N/A',
        ev_sales: '160.0x',
        peg_ratio: 'N/A (Deep Tech Moonshot)',
        institutional_conviction_tier: 'HIGH_GROWTH_SATELLITE'
      }
    },
    ECONOMIC_REASONING: {
      why_now: 'As classical silicon scaling faces thermal limits, hybrid quantum-AI algorithms for molecular discovery, cryptography, and optimization are reaching commercial inflection.',
      position_sizing: '2.0% to 3.5% asymmetric moonshot growth allocation.',
      risk_reward_ratio: '3.4:1 (Upside target $70.00 vs Stop $21.00)'
    },
    ACTION_PLAN: {
      recommended_entry_zone: '$27.50 - $31.50',
      stop_loss_level: 21.00,
      take_profit_stage_1: 45.00,
      take_profit_stage_2: 70.00
    },
    audit_score: 91
  },
  {
    id: 'asset-apld-05',
    asset_name: 'Applied Digital Corporation',
    ticker: 'APLD',
    asset_class: 'AI_INFRASTRUCTURE',
    exchange: 'NASDAQ',
    current_price: 8.90,
    market_cap_billions: 1.65,
    enterprise_value_billions: 2.10,
    ttm_revenue_millions: 165.0,
    revenue_growth_yoy_pct: 67.0,
    gross_margin_pct: 38.0,
    ps_ratio: 10.0,
    pe_ratio: 'N/A (Capex Stage)',
    forward_pe: 18.5,
    ev_to_revenue: 12.7,
    institutional_sentiment_score: 89,
    institutional_flow_trend: 'EXPANDING_POSITION',
    comparable_to_soundhound: true,
    soundhound_similarity_thesis: 'Comparable high-conviction AI enabler: Liquid-cooled AI HPC datacenters backed by direct NVIDIA equity investment.',
    analyst_rating: 'STRONG_BUY',
    target_price_base: 15.00,
    target_price_bull: 24.00,
    asymmetric_upside_pct: 169.7,
    institution_ownership_pct: 54.0,
    short_interest_pct: 19.5,
    QUALITATIVE_ANALYSIS: {
      core_thesis: 'Next-generation high-density, liquid-cooled High-Performance Computing (HPC) datacenters custom-engineered for AI gigawatt workloads. Backed by a direct $160M strategic financing round from NVIDIA and Related Companies.',
      moat_and_patents: 'Secured gigawatt-scale grid interconnections in North Dakota and Texas, bespoke closed-loop liquid-to-chip cooling designs supporting 100kW+ rack power densities.',
      enterprise_customers: [
        'NVIDIA Inception Infrastructure Partners',
        'Hyperscaler Cloud AI lease agreements (400MW long-term PPA pipelines)',
        'Frontier AI training startups requiring ultra-dense liquid cooling'
      ],
      upcoming_catalysts_60_days: [
        'Energization and lease execution of Ellendale 100MW HPC Campus Phase 1',
        'Finalization of multi-billion dollar hyperscaler anchor tenant lease agreement',
        'Refinancing and project debt closure at favorable utility-grade interest rates'
      ],
      wall_street_sentiment: 'Analysts (B. Riley, Needham, Lake Street, Roth MKM) see APLD as the cheapest pure-play datacenter capacity play in the public markets.',
      key_risks: 'High capital expenditure requirements and potential construction/transformer delivery delays.'
    },
    QUANTITATIVE_ANALYSIS: {
      technical_setups: {
        trend: 'Double-bottom reversal consolidation with institutional volume building at $7.80 - $8.50',
        support_level: 7.80,
        resistance_level: 10.20,
        rsi_14d: 54.8,
        volume_surge_indicator: 'NVIDIA funding news candle re-tested and held as structural support'
      },
      financial_health: {
        cash_and_equivalents_millions: 180.0,
        debt_millions: 450.0,
        runway_months: 'Strategic equity injection covers current construction capex',
        fcf_status: 'Transitioning to massive contracted EBITDA as HPC campuses energize'
      },
      smart_money_signals: [
        'Direct strategic equity investment from NVIDIA ($160M round)',
        'Secured power agreements (GW-scale) are the #1 scarcest asset in the entire AI value chain',
        'Massive short float (19.5%) prone to violent short-covering upon tenant announcement'
      ],
      valuation_multiples: {
        trailing_pe: 'N/A (Asset Construction)',
        forward_pe: '18.5x (Post-Energization EBITDA)',
        ev_sales: '12.7x',
        peg_ratio: '0.42',
        institutional_conviction_tier: 'TIER_1_ALPHA'
      }
    },
    ECONOMIC_REASONING: {
      why_now: 'Power is the new oil. AI training clusters are bottlenecked strictly by electrical megawatts and specialized liquid cooling, where APLD owns shovel-ready capacity.',
      position_sizing: '3.0% to 5.0% asymmetric high-beta value play.',
      risk_reward_ratio: '4.5:1 (Upside target $24.00 vs Stop $6.20)'
    },
    ACTION_PLAN: {
      recommended_entry_zone: '$8.00 - $8.90',
      stop_loss_level: 6.20,
      take_profit_stage_1: 15.00,
      take_profit_stage_2: 24.00
    },
    audit_score: 92
  },
  {
    id: 'asset-ai-06',
    asset_name: 'C3.ai, Inc.',
    ticker: 'AI',
    asset_class: 'AI_EQUITY',
    exchange: 'NYSE',
    current_price: 27.40,
    market_cap_billions: 3.55,
    enterprise_value_billions: 2.80,
    ttm_revenue_millions: 345.0,
    revenue_growth_yoy_pct: 28.5,
    gross_margin_pct: 69.8,
    ps_ratio: 10.3,
    pe_ratio: 'N/A (Turnaround)',
    forward_pe: 38.0,
    ev_to_revenue: 8.1,
    institutional_sentiment_score: 84,
    institutional_flow_trend: 'ACCUMULATION',
    comparable_to_soundhound: true,
    soundhound_similarity_thesis: 'Direct AI Application Layer peer to SoundHound: Pure-play generative AI software for defense, oil & gas, and industrial predictive maintenance.',
    analyst_rating: 'BUY',
    target_price_base: 36.00,
    target_price_bull: 52.00,
    asymmetric_upside_pct: 89.8,
    institution_ownership_pct: 41.0,
    short_interest_pct: 26.4,
    QUALITATIVE_ANALYSIS: {
      core_thesis: 'Pioneer in enterprise AI application suites with 100+ turnkey domain models. Successfully transitioned from subscription pricing to consumption-based billing with accelerating federal and defense contract momentum.',
      moat_and_patents: 'Model-driven architecture with pre-built generative AI engines for supply chain optimization, predictive maintenance, and fraud detection integrated with AWS, Google Cloud, and Azure.',
      enterprise_customers: [
        'US Air Force, Missile Defense Agency (Defense)',
        'Baker Hughes, Shell, Enel (Energy & Utilities)',
        'Koch Industries, Con Edison, Holcim'
      ],
      upcoming_catalysts_60_days: [
        'Expansion of Baker Hughes strategic joint marketing partnership',
        'State and local government generative AI portal deployments',
        'Positive free cash flow crossover in upcoming fiscal quarter'
      ],
      wall_street_sentiment: 'KeyBanc and D.A. Davidson highlight surging pilot-to-production conversion rates under the consumption model.',
      key_risks: 'High short interest and historical lumpiness in multi-year contract renewals.'
    },
    QUANTITATIVE_ANALYSIS: {
      technical_setups: {
        trend: 'Accumulation base forming around the $24.00 - $27.00 consolidation zone with rising 20-day EMA',
        support_level: 23.50,
        resistance_level: 32.00,
        rsi_14d: 56.2,
        volume_surge_indicator: 'Rising on-balance volume (OBV) indicating institutional accumulation'
      },
      financial_health: {
        cash_and_equivalents_millions: 750.0,
        debt_millions: 0.0,
        runway_months: 'Zero debt, $750M liquid cash provides >5 years runway',
        fcf_status: 'Targeting sustained positive cash flow in 2H FY2025'
      },
      smart_money_signals: [
        'Zero debt balance sheet with $750M in high-yield short-term cash reserves',
        'Short float of 26.4% creates high short-squeeze sensitivity on earnings beats',
        'Consumption billing model deal count increased 85% year-over-year'
      ],
      valuation_multiples: {
        trailing_pe: 'N/A',
        forward_pe: '38.0x (Adjusted Cash Flow)',
        ev_sales: '8.1x',
        peg_ratio: '0.62',
        institutional_conviction_tier: 'HIGH_GROWTH_SATELLITE'
      }
    },
    ECONOMIC_REASONING: {
      why_now: 'Industrial and defense sectors are aggressively procuring proven AI applications to reduce physical operational downtime.',
      position_sizing: '2.5% to 4.0% high-beta allocation.',
      risk_reward_ratio: '3.2:1 (Upside target $52.00 vs Stop $19.50)'
    },
    ACTION_PLAN: {
      recommended_entry_zone: '$25.00 - $27.50',
      stop_loss_level: 19.50,
      take_profit_stage_1: 36.00,
      take_profit_stage_2: 52.00
    },
    audit_score: 87
  },
  {
    id: 'asset-bbai-07',
    asset_name: 'BigBear.ai Holdings, Inc.',
    ticker: 'BBAI',
    asset_class: 'AI_EQUITY',
    exchange: 'NYSE',
    current_price: 3.45,
    market_cap_billions: 0.78,
    enterprise_value_billions: 0.92,
    ttm_revenue_millions: 160.0,
    revenue_growth_yoy_pct: 35.0,
    gross_margin_pct: 46.2,
    ps_ratio: 4.8,
    pe_ratio: 'N/A (Turnaround)',
    forward_pe: 29.5,
    ev_to_revenue: 5.7,
    institutional_sentiment_score: 86,
    institutional_flow_trend: 'STRONG_INFLOW',
    comparable_to_soundhound: true,
    soundhound_similarity_thesis: 'Direct low-cap AI peer to SoundHound: Vision AI, autonomous edge analytics, and airport/defense biometric AI systems.',
    analyst_rating: 'BUY',
    target_price_base: 5.50,
    target_price_bull: 8.50,
    asymmetric_upside_pct: 146.4,
    institution_ownership_pct: 33.0,
    short_interest_pct: 16.8,
    QUALITATIVE_ANALYSIS: {
      core_thesis: 'Autonomous decision intelligence and edge computer vision leader. Following the Pangiam acquisition, BigBear.ai commands the primary biometric and facial recognition gateway across major global airports and US Homeland Security.',
      moat_and_patents: 'Proprietary computer vision algorithms certified by DHS, CBP, and TSA for non-intrusive airport passenger biometric processing and DoD theater logistics.',
      enterprise_customers: [
        'US Department of Defense (US Army, NAVAIR)',
        'US Customs and Border Protection & TSA',
        'Major international airline hubs (Heathrow, Denver, Abu Dhabi)'
      ],
      upcoming_catalysts_60_days: [
        'Expansion of Pangiam biometric identity verification across 15+ additional international airports',
        'DoD logistics decision intelligence contract awards under Replicator initiative',
        'Debt restructuring reducing interest expenses'
      ],
      wall_street_sentiment: 'HC Wainwright and Cantor Fitzgerald note Pangiam acquisition establishes defensible recurring government ARR.',
      key_risks: 'Lower gross margins than pure software SaaS due to federal deployment cycles.'
    },
    QUANTITATIVE_ANALYSIS: {
      technical_setups: {
        trend: 'Rounding bottom breakout with surging accumulation volume above $2.80 support',
        support_level: 2.80,
        resistance_level: 4.20,
        rsi_14d: 59.8,
        volume_surge_indicator: 'Multiple 50M+ volume days during defense contract expansion rallies'
      },
      financial_health: {
        cash_and_equivalents_millions: 72.0,
        debt_millions: 140.0,
        runway_months: '24+ months with improving operating cash flow profile',
        fcf_status: 'Pangiam integration drives positive adjusted EBITDA in FY2025'
      },
      smart_money_signals: [
        'Pangiam acquisition completed creating an undisputed moat in homeland security vision AI',
        '16.8% short interest creates high asymmetric squeeze potential',
        'Prime contractor role on key US Air Force and Army modernization programs'
      ],
      valuation_multiples: {
        trailing_pe: 'N/A',
        forward_pe: '29.5x',
        ev_sales: '5.7x',
        peg_ratio: '0.45 (Low-cap value multiple)',
        institutional_conviction_tier: 'HIGH_GROWTH_SATELLITE'
      }
    },
    ECONOMIC_REASONING: {
      why_now: 'Biometric edge vision and defense logistics are high-priority non-discretionary budget items for national security.',
      position_sizing: '2.0% to 3.5% asymmetric micro-cap growth position.',
      risk_reward_ratio: '4.0:1 (Upside target $8.50 vs Stop $2.20)'
    },
    ACTION_PLAN: {
      recommended_entry_zone: '$2.90 - $3.50',
      stop_loss_level: 2.20,
      take_profit_stage_1: 5.50,
      take_profit_stage_2: 8.50
    },
    audit_score: 85
  },
  {
    id: 'asset-alab-08',
    asset_name: 'Astera Labs, Inc.',
    ticker: 'ALAB',
    asset_class: 'AI_INFRASTRUCTURE',
    exchange: 'NASDAQ',
    current_price: 88.50,
    market_cap_billions: 13.80,
    enterprise_value_billions: 12.90,
    ttm_revenue_millions: 410.0,
    revenue_growth_yoy_pct: 120.0,
    gross_margin_pct: 77.5,
    ps_ratio: 31.4,
    pe_ratio: 84.6,
    forward_pe: 44.2,
    ev_to_revenue: 31.4,
    institutional_sentiment_score: 96,
    institutional_flow_trend: 'STRONG_INFLOW',
    comparable_to_soundhound: true,
    soundhound_similarity_thesis: 'High-growth AI pure-play peer: Semiconductor connectivity and PCIe/CXL retimers enabling GPU-to-memory clustering for enterprise AI.',
    analyst_rating: 'STRONG_BUY',
    target_price_base: 115.00,
    target_price_bull: 145.00,
    asymmetric_upside_pct: 63.8,
    institution_ownership_pct: 68.0,
    short_interest_pct: 7.2,
    QUALITATIVE_ANALYSIS: {
      core_thesis: 'The semiconductor connectivity backbone of AI infrastructure. Astera Labs produces smart PCIe, CXL, and Ethernet retimers/controllers that eliminate data bottlenecks between NVIDIA/AMD GPUs, accelerators, and CPU memory pools in AI servers.',
      moat_and_patents: 'COSMOS software suite integrated with Aries, Taurus, and Leo hardware modules, creating a proprietary hardware-software ecosystem deployed across every tier-1 cloud hyperscaler.',
      enterprise_customers: [
        'NVIDIA (DGX and Blackwell reference designs)',
        'Microsoft Azure, Amazon AWS, Google Cloud, Meta',
        'Leading ODM server makers (Supermicro, Dell, Foxconn)'
      ],
      upcoming_catalysts_60_days: [
        'Blackwell B200 and Ultra scale-out server shipments requiring 4x more Astera content per rack',
        'Scorpio Smart Fabric Switch ASIC volume production ramp',
        'Major hyperscaler CXL memory pooling production deployments'
      ],
      wall_street_sentiment: 'Goldman Sachs, Morgan Stanley, and J.P. Morgan rate ALAB as the highest gross-margin semiconductor pure-play levered directly to AI accelerator shipments.',
      key_risks: 'Customer concentration among the top 4 hyperscalers and potential in-house connectivity silicon from NVIDIA.'
    },
    QUANTITATIVE_ANALYSIS: {
      technical_setups: {
        trend: 'Stage 1 base breakout into all-time high blue-sky territory with institutional volume',
        support_level: 78.00,
        resistance_level: 98.00,
        rsi_14d: 66.4,
        volume_surge_indicator: 'Massive accumulation volume spikes on earnings beats and NVIDIA partnership announcements'
      },
      financial_health: {
        cash_and_equivalents_millions: 910.0,
        debt_millions: 0.0,
        runway_months: 'Zero debt, $910M in pristine liquidity',
        fcf_status: 'Positive and accelerating free cash flow margins (>30%)'
      },
      smart_money_signals: [
        'Industry-leading 77.5% gross margin reflects immense pricing power and lack of direct alternatives',
        'Over 68% institutional float held by premier technology growth mutual funds',
        'Triple-digit revenue growth with expanding content per server rack'
      ],
      valuation_multiples: {
        trailing_pe: '84.6x (GAAP)',
        forward_pe: '44.2x',
        ev_sales: '31.4x',
        peg_ratio: '0.85',
        institutional_conviction_tier: 'INSTITUTIONAL_CORE'
      }
    },
    ECONOMIC_REASONING: {
      why_now: 'As AI models grow from billions to trillions of parameters, the physical connectivity speed between chips is the single largest engineering bottleneck.',
      position_sizing: '4.0% to 6.0% core AI hardware infrastructure allocation.',
      risk_reward_ratio: '3.6:1 (Upside target $145.00 vs Stop $70.00)'
    },
    ACTION_PLAN: {
      recommended_entry_zone: '$82.00 - $89.00',
      stop_loss_level: 70.00,
      take_profit_stage_1: 115.00,
      take_profit_stage_2: 145.00
    },
    audit_score: 96
  }
];
