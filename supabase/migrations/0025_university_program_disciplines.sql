-- Disciplines a university offers within a program stream, e.g. the MS
-- stream at one university covering Computer Science and Data Science.
-- Chosen from the stream's specialisations.focus_areas, or typed in.
ALTER TABLE university_programs
    ADD COLUMN IF NOT EXISTS disciplines TEXT[] NOT NULL DEFAULT '{}';
