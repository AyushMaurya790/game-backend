const words: string[] = [
  "dog", "cat", "car", "tree", "house", "phone", "pizza", "apple",
  "banana", "sun", "moon", "star", "book", "chair", "table", "river",
  "mountain", "train", "airplane", "computer", "keyboard", "mouse",
  "camera", "football", "guitar", "elephant", "butterfly", "rainbow",
  "ocean", "castle", "dragon", "unicorn", "robot", "rocket", "planet"
];

export class WordService {
  private words: string[];

  constructor(customWords?: string[]) {
    this.words = customWords || words;
  }

  getRandomWords(count: number = 3): string[] {
    const shuffled = [...this.words].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, count);
  }

  getRandomWord(): string {
    const index = Math.floor(Math.random() * this.words.length);
    return this.words[index];
  }

  hideWord(word: string): string {
    return word.split("").map(() => "_").join(" ");
  }

  revealLetter(word: string, hiddenWord: string): string {
    const wordArr = word.split("");
    const hiddenArr = hiddenWord.split(" ");

    const hiddenIndexes: number[] = [];

    hiddenArr.forEach((char, index) => {
      if (char === "_") {
        hiddenIndexes.push(index);
      }
    });

    if (hiddenIndexes.length === 0) return hiddenWord;

    const randomIndex = hiddenIndexes[Math.floor(Math.random() * hiddenIndexes.length)];
    hiddenArr[randomIndex] = wordArr[randomIndex];

    return hiddenArr.join(" ");
  }

  checkGuess(guess: string, word: string): boolean {
    return guess.toLowerCase().trim() === word.toLowerCase().trim();
  }
}

export const wordService = new WordService();
