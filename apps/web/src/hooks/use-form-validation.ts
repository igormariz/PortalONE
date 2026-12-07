import { useCallback } from 'react';
import { useValidationAlert } from '@/components/ui/floating-alert';
import {
  extractApiValidationMessages,
  focusFirstInvalidField,
  isValidationApiError,
  type ValidationIssue,
} from '@/lib/form-validation';

type ShowIssuesOptions = {
  form?: HTMLFormElement | null;
  title?: string;
};

type ShowApiErrorOptions = ShowIssuesOptions & {
  fieldLabels?: Record<string, string>;
};

export function useFormValidation() {
  const { showValidationAlert } = useValidationAlert();

  const showIssues = useCallback(
    (issues: ValidationIssue[], options: ShowIssuesOptions = {}) => {
      const messages = issues
        .map((issue) => issue.message.trim())
        .filter(Boolean);

      if (messages.length === 0) return false;

      showValidationAlert({
        title: options.title ?? 'Verifique os campos obrigatórios',
        messages,
        tone: 'error',
      });
      focusFirstInvalidField(options.form, issues);
      return true;
    },
    [showValidationAlert],
  );

  const showApiValidationError = useCallback(
    (error: unknown, options: ShowApiErrorOptions = {}) => {
      if (!isValidationApiError(error)) return false;

      const issues = extractApiValidationMessages(error, options.fieldLabels);
      if (issues.length === 0) return false;

      showValidationAlert({
        title: options.title ?? 'Erro de preenchimento',
        messages: issues.map((issue) => issue.message),
        tone: 'error',
      });
      focusFirstInvalidField(options.form, issues);
      return true;
    },
    [showValidationAlert],
  );

  return { showIssues, showApiValidationError };
}
