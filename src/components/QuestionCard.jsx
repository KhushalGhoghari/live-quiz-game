import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import Timer from './Timer';

const OPTION_LABELS = ['A', 'B', 'C', 'D'];

export default function QuestionCard({
  questionData,
  endsAt,
  isActive,
  questionEnded,
  correctIndex = null,
  hasAnswered = false,
  selectedOption = null,
  answerResult = null,
  onSelectOption,
  readOnly = false,
  clockOffsetMs = 0,
}) {
  const [expiredLocally, setExpiredLocally] = useState(false);

  useEffect(() => {
    if (!endsAt || !isActive) {
      setExpiredLocally(!isActive);
      return;
    }

    const checkExpiry = () => {
      setExpiredLocally(Date.now() + clockOffsetMs >= endsAt);
    };

    checkExpiry();
    const interval = setInterval(checkExpiry, 100);
    return () => clearInterval(interval);
  }, [endsAt, isActive, clockOffsetMs]);

  if (!questionData) {
    return null;
  }

  const { questionIndex, totalQuestions, question, durationMs } = questionData;
  const buttonsDisabled =
    readOnly || hasAnswered || questionEnded || !isActive || expiredLocally;

  return (
    <div className={`question-card ${readOnly ? 'question-card-readonly' : ''}`}>
      <div className="question-meta">
        <span className="question-badge">
          Question {questionIndex + 1} of {totalQuestions}
        </span>
        {readOnly ? (
          <span className="question-status-pill status-readonly">
            Host Preview (Players answer on Player screen)
          </span>
        ) : questionEnded ? (
          <span className="question-status-pill status-ended">Question Ended</span>
        ) : hasAnswered ? (
          <span className="question-status-pill status-submitted">Answer Locked</span>
        ) : (
          <span className="question-status-pill status-live">Select an Answer</span>
        )}
      </div>

      <Timer
        endsAt={endsAt}
        durationMs={durationMs || 10000}
        isActive={isActive && !questionEnded}
        clockOffsetMs={clockOffsetMs}
      />

      <h2 className="question-text">{question.text}</h2>

      <div className="options-grid">
        {question.options.map((optionText, idx) => {
          const isSelected = selectedOption === idx;
          const isCorrectOption = questionEnded && correctIndex === idx;
          const isWrongSelected =
            (questionEnded && isSelected && correctIndex !== null && correctIndex !== idx) ||
            (!questionEnded && isSelected && answerResult?.accepted && !answerResult.isCorrect);
          const isConfirmedCorrect =
            isCorrectOption ||
            (isSelected && answerResult?.accepted && answerResult.isCorrect);

          let optionClass = 'option-btn';
          if (isConfirmedCorrect) {
            optionClass += ' option-correct';
          } else if (isWrongSelected) {
            optionClass += ' option-wrong';
          } else if (isSelected) {
            optionClass += ' option-selected';
          }

          return (
            <button
              key={idx}
              type="button"
              disabled={buttonsDisabled}
              onClick={() => onSelectOption && onSelectOption(idx)}
              className={optionClass}
            >
              <span className="option-letter">{OPTION_LABELS[idx]}</span>
              <span className="option-text">{optionText}</span>
              {isConfirmedCorrect && <CheckCircle2 size={18} className="option-icon" />}
              {isWrongSelected && <XCircle size={18} className="option-icon" />}
            </button>
          );
        })}
      </div>

      {answerResult && answerResult.accepted && (
        <div
          className={`feedback-banner ${
            answerResult.isCorrect ? 'feedback-correct' : 'feedback-incorrect'
          }`}
        >
          {answerResult.isCorrect ? (
            <span>
              Correct! You earned <strong>+{answerResult.pointsEarned} pts</strong>
            </span>
          ) : (
            <span>Incorrect answer. +0 points this round.</span>
          )}
        </div>
      )}

      {answerResult && !answerResult.accepted && answerResult.reason && (
        <div className="feedback-banner feedback-incorrect">{answerResult.reason}</div>
      )}
    </div>
  );
}
