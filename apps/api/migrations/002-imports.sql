CREATE TABLE research_imports (
    id uuid PRIMARY KEY,
    name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    content_digest text NOT NULL UNIQUE,
    questionnaire jsonb NOT NULL,
    total_rows integer NOT NULL CHECK (total_rows > 0),
    eligible_rows integer NOT NULL CHECK (eligible_rows BETWEEN 0 AND total_rows)
);

CREATE TABLE research_answers (
    import_id uuid NOT NULL REFERENCES research_imports (id) ON DELETE CASCADE,
    row_number integer NOT NULL,
    answers jsonb NOT NULL,
    PRIMARY KEY (import_id, row_number)
);
