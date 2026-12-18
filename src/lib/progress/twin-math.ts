/** The FSRS forgetting curve: the chance of still knowing something `days` after the last review. At `days = stability` it is 90%. */
export const recall = (days: number, stability: number) => (1 + (19 / 81) * (Math.max(0, days) / Math.max(0.05, stability))) ** -0.5;
/** With four options, a question you have not shown you know is worth a one-in-four guess. */
export const GUESS = 0.25;
