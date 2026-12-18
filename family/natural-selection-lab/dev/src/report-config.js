/* Natural Selection Lab: lab report structure. Change the sections, questions and sentence
   starters here; the app builds the report screen, the copied text and the printout from this list.
   kind: 'prediction' | 'data' | 'questions' */
(function (root) {
  'use strict';
  var REPORT = {
    title: 'Natural Selection Lab Report',
    sections: [
      { id: 'prediction', kind: 'prediction', title: '1. Prediction',
        help: 'What you predicted before your first run. You can still add to your reasons.' },
      { id: 'data', kind: 'data', title: '2. Data',
        help: 'Pick the runs to include, then cite specific generations as evidence.' },
      { id: 'cer', kind: 'questions', title: '3. Claim, Evidence, Reasoning', questions: [
        { id: 'claim', label: 'Claim', prompt: 'What happened to your population over time, and why?',
          starters: ['Over the generations, the population changed because ', 'In this environment, ___ became more common because '] },
        { id: 'evidence', label: 'Evidence', prompt: 'Use numbers from your data. Name the generations.',
          starters: ['In generation ___, ___% of the population had ___. By generation ___, it was ___%.', 'After the ___, the population dropped from ___ to ___.'] },
        { id: 'reasoning', label: 'Reasoning', prompt: 'Connect your evidence to natural selection: variation, inheritance, survival and reproduction.',
          starters: ['Individuals with ___ were more likely to survive the ___ because ', 'The survivors passed ___ on to their offspring, so '] }
      ] },
      { id: 'compare', kind: 'questions', title: '4. Control vs. field biologist run', questions: [
        { id: 'compare', label: 'Compare', prompt: 'Compare a run with no actions (control) to a run where you brought in migrants. What did the migrants change? What could they not change?',
          starters: ['In my control run, ', 'When I brought in migrants with ___, ', 'The migrants could not '] }
      ] },
      { id: 'reflection', kind: 'questions', title: '5. Reflection', questions: [
        { id: 'r1', label: 'Individuals or population?', prompt: 'Did individual animals change, or did the population change? Use your data.',
          starters: ['Each individual ___ its whole life, but the population ', 'For example, in generation ___ '] },
        { id: 'r2', label: 'Where did helpful variants come from?', prompt: 'Where did the variants that helped come from? Could the animals have grown them because they needed them?',
          starters: ['The helpful variants were already ', 'New variants can only appear by '] },
        { id: 'r3', label: 'Best everywhere?', prompt: 'Was any trait choice best in every environment? Explain with an example.',
          starters: ['No. For example, ___ helped during the ___, but '] },
        { id: 'r4', label: 'Variation', prompt: 'Why did having variation help (or not help) your population?',
          starters: ['Having variation in ___ helped because ', 'My population died out because '] }
      ] }
    ]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = REPORT; else root.NS_REPORT = REPORT;
})(this);
