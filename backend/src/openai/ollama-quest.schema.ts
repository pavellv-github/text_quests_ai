const str = { type: 'string' } as const;
const integer = { type: 'integer', minimum: 1 } as const;
const strings = { type: 'array', items: str } as const;
const character = {
  type: 'object',
  properties: { name: str, role: str, status: str, relation: str },
  required: ['name', 'role', 'status', 'relation'],
  additionalProperties: false,
};
const gameState = {
  genre: str, difficulty: str, heroName: str, currentStep: integer, maxSteps: integer,
  title: str, worldDescription: str, globalGoal: str,
  characters: { type: 'array', items: character },
  keyEvents: strings,
  activeFlags: { type: 'object', additionalProperties: { type: 'boolean' } },
  inventory: strings, recentSummary: str,
};

export const OLLAMA_QUEST_SCHEMA = {
  type: 'object',
  properties: {
    title: str, scene: str, choices: { ...strings, maxItems: 3 },
    gameState: {
      type: 'object', properties: gameState, required: Object.keys(gameState),
      additionalProperties: false,
    },
    finished: { type: 'boolean' },
  },
  required: ['scene', 'choices', 'gameState', 'finished'],
  additionalProperties: false,
};
