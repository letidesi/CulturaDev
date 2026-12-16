import { Button, Input } from 'antd';
import { useState } from 'react';
import type { importText } from '../lib/import-text';

export function ImportQuestions({
  columns,
  text,
}: {
  columns: string[];
  text: (typeof importText)[keyof typeof importText];
}) {
  const [questions, setQuestions] = useState([0]);
  const choices = columns.map((column) => (
    <option key={column}>{column}</option>
  ));

  return (
    <div className="imports-flow">
      <fieldset className="import-question">
        <legend>{text.eligibility}</legend>
        <label className="imports-field">
          {text.eligibilityColumn}
          <select name="eligibility" required defaultValue="">
            <option value="" disabled>
              {text.chooseColumn}
            </option>
            {choices}
          </select>
        </label>
        <div className="import-options">
          <label className="imports-field">
            {text.eligible}
            <Input.TextArea
              name="eligible"
              required
              rows={2}
              defaultValue={text.yes}
            />
          </label>
          <label className="imports-field">
            {text.ineligible}
            <Input
              name="ineligible"
              required
              maxLength={250}
              defaultValue={text.no}
            />
          </label>
        </div>
      </fieldset>
      {questions.map((id, index) => (
        <fieldset className="import-question" key={id}>
          <legend>
            {text.question} {index + 1}
          </legend>
          <label className="imports-field">
            {text.questionColumn}
            <select name={`column-${id}`} required defaultValue="">
              <option value="" disabled>
                {text.chooseColumn}
              </option>
              {choices}
            </select>
          </label>
          <label className="imports-field">
            {text.kind}
            <select name={`kind-${id}`}>
              <option value="single">{text.single}</option>
              <option value="multiple">{text.multiple}</option>
            </select>
          </label>
          <label className="imports-field">
            {text.dimension}
            <Input name={`dimension-${id}`} maxLength={250} />
          </label>
          <label className="imports-field">
            {text.answers}
            <Input.TextArea
              name={`answers-${id}`}
              required
              rows={3}
              placeholder={text.answersExample}
            />
          </label>
          {questions.length > 1 && (
            <Button
              onClick={() =>
                setQuestions(questions.filter((item) => item !== id))
              }
            >
              {text.removeQuestion}
            </Button>
          )}
        </fieldset>
      ))}
      <div>
        <Button
          disabled={questions.length >= Math.min(40, columns.length - 1)}
          onClick={() =>
            setQuestions([...questions, Math.max(...questions) + 1])
          }
        >
          {text.addQuestion}
        </Button>
      </div>
    </div>
  );
}
