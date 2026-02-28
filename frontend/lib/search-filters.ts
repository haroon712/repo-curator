import {
  type FieldErrors,
  isSingleToken,
  isValidDateString,
  parseOptionalBoolean,
  parseOptionalInt
} from "@/lib/api";

export type SearchFilters = {
  language?: string;
  topic?: string;
  stars_min?: number;
  stars_max?: number;
  pushed_after?: string;
  archived?: boolean;
  fork?: boolean;
};

export function normalizeSearchFilters(input: Record<string, unknown>) {
  const errors: FieldErrors = {};
  const filters: SearchFilters = {};

  if (input.language !== undefined) {
    if (typeof input.language !== "string") {
      errors.language = "Language must be a string.";
    } else {
      const language = input.language.trim();
      if (language !== "") {
        if (!isSingleToken(language)) {
          errors.language = "Language must be a single token.";
        } else {
          filters.language = language;
        }
      }
    }
  }

  if (input.topic !== undefined) {
    if (typeof input.topic !== "string") {
      errors.topic = "Topic must be a string.";
    } else {
      const topic = input.topic.trim();
      if (topic !== "") {
        if (!isSingleToken(topic)) {
          errors.topic = "Topic must be a single token.";
        } else {
          filters.topic = topic;
        }
      }
    }
  }

  if (input.stars_min !== undefined) {
    const starsMin = parseOptionalInt(input.stars_min);
    if (starsMin === undefined) {
      errors.stars_min = "stars_min must be an integer.";
    } else {
      filters.stars_min = starsMin;
    }
  }

  if (input.stars_max !== undefined) {
    const starsMax = parseOptionalInt(input.stars_max);
    if (starsMax === undefined) {
      errors.stars_max = "stars_max must be an integer.";
    } else {
      filters.stars_max = starsMax;
    }
  }

  if (input.pushed_after !== undefined) {
    if (typeof input.pushed_after !== "string" || input.pushed_after.trim() === "") {
      errors.pushed_after = "pushed_after must be an ISO date string.";
    } else if (!isValidDateString(input.pushed_after)) {
      errors.pushed_after = "pushed_after must be a valid ISO date string.";
    } else {
      filters.pushed_after = input.pushed_after;
    }
  }

  if (input.archived !== undefined) {
    const archived = parseOptionalBoolean(input.archived);
    if (archived === undefined) {
      errors.archived = "archived must be a boolean.";
    } else {
      filters.archived = archived;
    }
  }

  if (input.fork !== undefined) {
    const fork = parseOptionalBoolean(input.fork);
    if (fork === undefined) {
      errors.fork = "fork must be a boolean.";
    } else {
      filters.fork = fork;
    }
  }

  if (
    filters.stars_min !== undefined &&
    filters.stars_max !== undefined &&
    filters.stars_min > filters.stars_max
  ) {
    errors.stars_min = "stars_min must be less than or equal to stars_max.";
    errors.stars_max = "stars_max must be greater than or equal to stars_min.";
  }

  return { filters, errors };
}

export function buildGitHubSearchQuery(query: string, filters: SearchFilters) {
  const parts = [query.trim()].filter(Boolean);

  if (filters.language) parts.push(`language:${filters.language}`);
  if (filters.topic) parts.push(`topic:${filters.topic}`);
  const archived = filters.archived ?? false;
  const fork = filters.fork ?? false;
  parts.push(`archived:${archived ? "true" : "false"}`);
  parts.push(`fork:${fork ? "true" : "false"}`);

  if (filters.stars_min !== undefined && filters.stars_max !== undefined) {
    parts.push(`stars:${filters.stars_min}..${filters.stars_max}`);
  } else if (filters.stars_min !== undefined) {
    parts.push(`stars:>=${filters.stars_min}`);
  } else if (filters.stars_max !== undefined) {
    parts.push(`stars:<=${filters.stars_max}`);
  }

  if (filters.pushed_after) {
    parts.push(`pushed:>=${filters.pushed_after}`);
  }

  return parts.join(" ").trim();
}
