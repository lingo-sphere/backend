/**
 * @file srs.enums.ts
 * @description SRS (Spaced Repetition System) enums
 */

export enum SrsContentType {
  VOCABULARY = 'VOCABULARY',
  GRAMMAR = 'GRAMMAR',
  IPA = 'IPA',
  QUESTION = 'QUESTION',
  MISTAKE = 'MISTAKE',
  SPEAKING = 'SPEAKING',
  WRITING = 'WRITING',
}

export enum SrsDueType {
  NEW = 'NEW',
  LEARNING = 'LEARNING',
  REVIEW = 'REVIEW',
  RELEARNING = 'RELEARNING',
}
