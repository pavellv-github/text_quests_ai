import { useQuestStore } from './useQuestStore';

test('updates the last scene from the API and clears it before a new quest', () => {
  const { setQuestSetup, setCurrentStep, resetQuest } = useQuestStore.getState();
  setQuestSetup({ heroName: 'Ира', genre: 'Детектив', difficulty: 'Лёгкая', totalSteps: 2 });
  setCurrentStep({
    sessionId: 'session-local', title: 'Квест', scene: 'Люк закрыт', choices: ['Открыть'],
    currentStep: 1, totalSteps: 2, finished: false,
  });
  expect(useQuestStore.getState()).toMatchObject({ heroName: 'Ира', currentStep: 1, choices: ['Открыть'] });
  setCurrentStep({
    sessionId: 'session-local', title: 'Квест', scene: 'Финал', choices: [],
    currentStep: 2, totalSteps: 2, finished: true,
  });
  expect(useQuestStore.getState()).toMatchObject({ scene: 'Финал', finished: true, choices: [] });
  resetQuest();
  expect(useQuestStore.getState()).toMatchObject({ sessionId: null, currentStep: 0, heroName: '', finished: false });
});
