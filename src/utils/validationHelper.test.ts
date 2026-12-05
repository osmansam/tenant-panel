import { describe, expect, it } from "vitest";
import { getFieldConstraints, isFieldRequired, parseValidationRules, validateField } from "./validationHelper";

describe("backend validation tags", () => {
  it("accepts absent tags and both backend tag envelopes", () => {
    expect(parseValidationRules()).toEqual({});
    expect(parseValidationRules('validate:"required,email"')).toEqual({ required: true, email: true });
    expect(parseValidationRules("validate:required")).toEqual({ required: true });
    expect(isFieldRequired()).toBe(false);
    expect(isFieldRequired("required")).toBe(true);
    expect(isFieldRequired("required,auto")).toBe(false);
  });

  it("extracts numeric input constraints and ignores malformed limits", () => {
    expect(getFieldConstraints("required,minlength=2,maxlength=12,min=-5,max=100,pattern=^[A-Z]+$")).toEqual({
      required: true, minLength: 2, maxLength: 12, min: -5, max: 100, pattern: "^[A-Z]+$",
    });
    expect(parseValidationRules("min=bad,max=,minlength=oops,maxlength=oops")).toEqual({});
  });

  it("preserves messages, dates and enum options supplied by the backend", () => {
    expect(parseValidationRules("required requiredMessage=Choose a value,minlength=3 minlengthMessage=Too short,maxlength=8 maxlengthMessage=Too long,min=2 minMessage=Too small,max=7 maxMessage=Too large")).toMatchObject({
      required: true, requiredMessage: "Choose a value", minlength: 3, minlengthMessage: "Too short",
      maxlength: 8, maxlengthMessage: "Too long", min: 2, minMessage: "Too small", max: 7, maxMessage: "Too large",
    });
    expect(parseValidationRules("minDate=2026-01-01,maxDate=2026-12-31,enum=draft|published")).toEqual({ minDate: "2026-01-01", maxDate: "2026-12-31", enum: ["draft", "published"] });
    expect(parseValidationRules("minDate=,maxDate=,enum=,pattern=")).toEqual({});
  });

  it.each([
    ["email", "a@example.test", "invalid", "Please enter a valid email address"],
    ["phone", "+1234567890", "letters", "Please enter a valid phone number"],
    ["url", "https://example.test/path", "invalid", "Please enter a valid URL"],
    ["creditcard", "4111 1111 1111 1111", "4111 1111 1111 1112", "Please enter a valid credit card number"],
    ["alpha", "Letters", "Letters1", "Only alphabetic characters are allowed"],
    ["numeric", "123", "12A", "Only numeric characters are allowed"],
    ["lowercase", "lower", "UPPER", "Value must be in lowercase"],
    ["uppercase", "UPPER", "lower", "Value must be in uppercase"],
    ["pattern=^[A-Z]+$", "ABC", "abc", "Value does not match the required pattern"],
  ])("enforces %s after parsing its backend tag", (tag, valid, invalid, message) => {
    const rules = parseValidationRules(tag);
    expect(validateField(valid, rules, "string")).toBeNull();
    expect(validateField(invalid, rules, "string")).toBe(message);
  });

  it("handles required values, cardinality bounds and invalid regular expressions", () => {
    expect(validateField("", { required: true, requiredMessage: "Choose one" }, "string")).toBe("Choose one");
    expect(validateField(undefined, { email: true }, "string")).toBeNull();
    expect(validateField("ab", { minlength: 3 }, "string")).toBe("Minimum length is 3 characters");
    expect(validateField("abcd", { maxlength: 3 }, "text")).toBe("Maximum length is 3 characters");
    expect(validateField("x", { pattern: "[" }, "string")).toBe("Invalid pattern validation");
    expect(validateField([], { minlength: 1 }, "array")).toBe("Minimum 1 items required");
    expect(validateField([1, 2], { maxlength: 1 }, "array")).toBe("Maximum 1 items allowed");
    expect(validateField([1], { minlength: 1, maxlength: 1 }, "array")).toBeNull();
    expect(validateField("abc!", { alphanumeric: true }, "string")).toBe("Only alphanumeric characters are allowed");
    expect(validateField("not-digits", { creditcard: true }, "string")).toBe("Please enter a valid credit card number");
  });

  it("enforces numeric ranges and signs without rejecting boundary values", () => {
    const rules = parseValidationRules("min=2,max=7");
    expect(validateField(2, rules, "number")).toBeNull();
    expect(validateField("7", rules, "decimal")).toBeNull();
    expect(validateField(1, rules, "int")).toBe("Minimum value is 2");
    expect(validateField(8, rules, "float")).toBe("Maximum value is 7");
    expect(validateField("bad", rules, "number")).toBe("Please enter a valid number");
    expect(validateField(0, { positive: true }, "number")).toBe("Value must be positive");
    expect(validateField(0, { negative: true }, "number")).toBe("Value must be negative");
    expect(validateField(1, { positive: true }, "number")).toBeNull();
    expect(validateField(-1, { negative: true }, "number")).toBeNull();
  });

  it("enforces date and enum constraints", () => {
    const rules = parseValidationRules("minDate=2026-01-01,maxDate=2026-12-31");
    expect(validateField(new Date(2026, 5, 1), rules, "date")).toBeNull();
    expect(validateField("not-a-date", rules, "date")).toBe("Please enter a valid date");
    expect(validateField(new Date(2025, 5, 1), rules, "date")).toBe("Date must be on or after 2026-01-01");
    expect(validateField(new Date(2027, 5, 1), rules, "date")).toBe("Date must be on or before 2026-12-31");
    expect(validateField("draft", { enum: ["draft", "published"] }, "string")).toBeNull();
    expect(validateField("other", { enum: ["draft", "published"] }, "string")).toBe("Value must be one of: draft, published");
  });
});
