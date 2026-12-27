import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FiPlus, FiTrash2 } from "react-icons/fi";
import { toast } from "react-toastify";
import { CheckSwitch } from "../../../common/CheckSwitch";
import { Field, useGetContainers } from "../../../utils/api/container";
import { buildPopulationSettings } from "../../../utils/populationSettingsValidation";
import { WorkspaceDialog } from "../../ui";
import { GenericButton } from "../FormElements/GenericButton";
import SelectInput from "../FormElements/SelectInput";
import TextInput from "../FormElements/TextInput";

interface AddFieldModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddField: (field: Field) => boolean | Promise<boolean>;
  containerFields?: Field[];
  containerName?: string;
  editField?: Field | null;
}

interface ValidationRule {
  type: string;
  value?: string | number | boolean;
  message?: string;
}

// Field types based on your Go validation code
const FIELD_TYPES = [
  { value: "string", label: "String" },
  { value: "int", label: "Integer" },
  { value: "float", label: "Float" },
  { value: "decimal", label: "Decimal" },
  { value: "boolean", label: "Boolean" },
  { value: "date", label: "Date" },
  { value: "object", label: "Object" },
  { value: "array", label: "Array" },
  { value: "stringArray", label: "String Array" },
  { value: "numberArray", label: "Number Array" },
  { value: "intArray", label: "Integer Array" },
  { value: "objectId", label: "Object ID" },
  { value: "objectIdArray", label: "Object ID Array" },
  { value: "autoIncrementId", label: "Auto Increment ID" },
  { value: "uuid", label: "UUID" },
  { value: "url", label: "URL" },
  { value: "ip", label: "IP Address" },
  { value: "enum", label: "Enum" },
];

const CHILD_FIELD_TYPES = FIELD_TYPES.filter(
  (option) => option.value !== "object" && option.value !== "array"
);

const isObjectReferenceType = (type?: string) =>
  type === "objectId" || type === "objectIdArray";

export const buildChildField = (
  childFieldDraft: Partial<Field>,
  childEnumValues: string
): Field => {
  const type = childFieldDraft.type?.trim() || "";

  return {
    name: childFieldDraft.name?.trim() || "",
    type,
    tag: childFieldDraft.tag || "",
    unique: childFieldDraft.unique || false,
    isSearchable: childFieldDraft.isSearchable || false,
    isLoginCredential: false,
    isHashed: false,
    isForceDelete: false,
    enumList:
      type === "enum" && childEnumValues
        ? childEnumValues
            .split("|")
            .map((item) => item.trim())
            .filter(Boolean)
        : undefined,
    objectSchemaName: isObjectReferenceType(type)
      ? childFieldDraft.objectSchemaName
      : undefined,
  };
};

// Common validation rules
const VALIDATION_RULES = {
  string: [
    "required",
    "minlength",
    "maxlength",
    "email",
    "phone",
    "url",
    "creditcard",
    "alphanumeric",
    "alpha",
    "numeric",
    "lowercase",
    "uppercase",
    "pattern",
  ],
  int: ["required", "min", "max", "positive", "negative"],
  float: ["required", "min", "max", "positive", "negative"],
  decimal: ["required", "min", "max", "positive", "negative"],
  boolean: ["required"],
  date: ["required", "minDate", "maxDate"],
  stringArray: ["required", "minlength", "maxlength"],
  numberArray: ["required", "minlength", "maxlength"],
  intArray: ["required", "minlength", "maxlength"],
  objectIdArray: ["required", "minlength", "maxlength"],
  objectId: ["required"],
  autoIncrementId: ["auto"],
  uuid: ["required"],
  url: ["required"],
  ip: ["required"],
  enum: ["required", "enum"],
  object: ["required"],
  array: ["required"],
};

export const AddFieldModal: React.FC<AddFieldModalProps> = ({
  isOpen,
  onClose,
  onAddField,
  containerFields = [],
  containerName,
  editField = null,
}) => {
  const { t } = useTranslation();
  const containers = useGetContainers();

  const [fieldData, setFieldData] = useState<Partial<Field>>({
    name: "",
    type: "string",
    tag: "",
    unique: false,
    isSearchable: true,
    isLoginCredential: false,
    isAuditIdentity: false,
    isHashed: false,
    isForceDelete: false,
    enumList: [],
  });

  const [validationRules, setValidationRules] = useState<ValidationRule[]>([]);
  const [enumValues, setEnumValues] = useState<string>("");
  const [equation, setEquation] = useState<string>("");
  const [childFields, setChildFields] = useState<Field[]>([]);
  const [childFieldDraft, setChildFieldDraft] = useState<Partial<Field>>({
    name: "",
    type: "string",
    tag: "",
    unique: false,
    isSearchable: true,
    enumList: [],
  });
  const [childEnumValues, setChildEnumValues] = useState<string>("");
  const [editingChildFieldIndex, setEditingChildFieldIndex] = useState<
    number | null
  >(null);

  const canHaveChildFields =
    fieldData.type === "object" || fieldData.type === "array";

  // Population settings state
  const [populationFieldName, setPopulationFieldName] = useState<string>("");
  const [populatedFields, setPopulatedFields] = useState<string[]>([]);
  const [displayFields, setDisplayFields] = useState<string[]>([]);
  const [inputSelectionField, setInputSelectionField] = useState<string>("");
  const [displayLabel, setDisplayLabel] = useState<string>("");

  // Pre-populate form when editing a field
  useEffect(() => {
    if (!isOpen) return; // Only run when modal is open

    if (editField) {
      setFieldData({
        name: editField.name,
        type: editField.type,
        tag: editField.tag,
        unique: editField.unique,
        isSearchable: editField.isSearchable,
        isLoginCredential: editField.isLoginCredential,
        isAuditIdentity: editField.isAuditIdentity,
        isHashed: editField.isHashed,
        isForceDelete: editField.isForceDelete,
        objectSchemaName: editField.objectSchemaName,
        enumList: editField.enumList,
      });

      // Parse enum values
      if (editField.enumList && editField.enumList.length > 0) {
        setEnumValues(editField.enumList.join("|"));
      }

      // Parse equation
      if (editField.equation) {
        setEquation(editField.equation);
      }

      // Parse tag for validation rules (this is a simplified parse)
      // You might want to improve this parsing logic
      if (editField.tag) {
        // Basic parsing - this could be enhanced
        const rules: ValidationRule[] = [];
        const tagParts = editField.tag.split(",");
        tagParts.forEach((part) => {
          const [key, ...valueParts] = part.split("=");
          const value = valueParts.join("=").replace(/"/g, "");
          if (key && !key.includes("Message")) {
            rules.push({ type: key, value: value || true });
          }
        });
        setValidationRules(rules);
      }

      // Parse population settings
      if (editField.populationSettings) {
        setPopulationFieldName(editField.populationSettings.fieldName || "");
        setPopulatedFields(editField.populationSettings.populatedFields || []);
        setDisplayFields(editField.populationSettings.displayFields || []);
        setInputSelectionField(
          editField.populationSettings.inputSelectionField || ""
        );
        setDisplayLabel(editField.populationSettings.displayLabel || "");
      } else {
        setPopulationFieldName(editField.objectSchemaName || "");
        setPopulatedFields([]);
        setDisplayFields([]);
        setInputSelectionField("");
        setDisplayLabel("");
      }

      setChildFields(editField.children || []);
      resetChildFieldDraft();
    } else {
      // Reset to default when not editing
      setFieldData({
        name: "",
        type: "string",
        tag: "",
        unique: false,
        isSearchable: true,
        isLoginCredential: false,
        isHashed: false,
        isForceDelete: false,
        enumList: [],
      });
      setValidationRules([]);
      setEnumValues("");
      setEquation("");
      setChildFields([]);
      resetChildFieldDraft();
      setPopulationFieldName("");
      setPopulatedFields([]);
      setDisplayFields([]);
      setInputSelectionField("");
      setDisplayLabel("");
    }
  }, [editField, isOpen]);

  // Get container options for objectSchemaName selection
  const containerOptions = useMemo(() => {
    return (
      containers?.map((c) => ({
        value: c.schemaName,
        label: c.schemaName,
      })) || []
    );
  }, [containers]);

  // Get fields from selected container for population settings
  const selectedContainerFields = useMemo(() => {
    if (!fieldData.objectSchemaName || !containers) return [];
    const selectedContainer = containers.find(
      (c) => c.schemaName === fieldData.objectSchemaName
    );
    if (!selectedContainer) return [];
    return (
      selectedContainer.fields?.map((f: Field) => ({
        value: f.name,
        label: f.name,
      })) || []
    );
  }, [fieldData.objectSchemaName, containers]);

  const handleFieldChange = (field: string, value: unknown) => {
    setFieldData((prev) => ({ ...prev, [field]: value }));
  };

  const resetChildFieldDraft = () => {
    setChildFieldDraft({
      name: "",
      type: "string",
      tag: "",
      unique: false,
      isSearchable: true,
      enumList: [],
    });
    setChildEnumValues("");
    setEditingChildFieldIndex(null);
  };

  const handleChildFieldDraftChange = (field: string, value: unknown) => {
    setChildFieldDraft((prev) => ({ ...prev, [field]: value }));
  };

  const handleSaveChildField = () => {
    const name = childFieldDraft.name?.trim();
    const type = childFieldDraft.type?.trim();

    if (!name) {
      toast.error(t("Child field name is required"));
      return;
    }

    if (!type) {
      toast.error(t("Child field type is required"));
      return;
    }

    const duplicate = childFields.some(
      (field, index) =>
        field.name === name && index !== editingChildFieldIndex
    );

    if (duplicate) {
      toast.error(t("Child field name already exists"));
      return;
    }

    const nextField = buildChildField(childFieldDraft, childEnumValues);

    setChildFields((prev) => {
      if (editingChildFieldIndex === null) {
        return [...prev, nextField];
      }

      return prev.map((field, index) =>
        index === editingChildFieldIndex ? nextField : field
      );
    });

    resetChildFieldDraft();
  };

  const handleEditChildField = (index: number) => {
    const field = childFields[index];
    if (!field) return;

    setChildFieldDraft({
      name: field.name,
      type: field.type,
      tag: field.tag || "",
      unique: field.unique || false,
      isSearchable: field.isSearchable || false,
      enumList: field.enumList,
      objectSchemaName: field.objectSchemaName,
    });
    setChildEnumValues(field.enumList?.join("|") || "");
    setEditingChildFieldIndex(index);
  };

  const handleRemoveChildField = (index: number) => {
    setChildFields((prev) =>
      prev.filter((_field, fieldIndex) => fieldIndex !== index)
    );
    if (editingChildFieldIndex === index) {
      resetChildFieldDraft();
    }
  };

  const addValidationRule = () => {
    setValidationRules((prev) => [
      ...prev,
      { type: "", value: "", message: "" },
    ]);
  };

  const updateValidationRule = (index: number, field: string, value: unknown) => {
    setValidationRules((prev) =>
      prev.map((rule, i) => (i === index ? { ...rule, [field]: value } : rule))
    );
  };

  const removeValidationRule = (index: number) => {
    setValidationRules((prev) => prev.filter((_, i) => i !== index));
  };

  const buildTagString = (): string => {
    const rules: string[] = [];

    validationRules.forEach((rule) => {
      if (!rule.type) return;

      let ruleStr = rule.type;

      // Add value if needed
      if (
        rule.value !== undefined &&
        rule.value !== "" &&
        rule.value !== false
      ) {
        if (typeof rule.value === "boolean" && rule.value) {
          // For boolean rules like 'required', 'email', etc.
          ruleStr = rule.type;
        } else {
          // For rules with values like 'min=5', 'maxlength=100'
          ruleStr = `${rule.type}="${rule.value}"`;
        }
      }

      // Add custom message if provided
      if (rule.message) {
        ruleStr += `,${rule.type}Message="${rule.message}"`;
      }

      rules.push(ruleStr);
    });

    return rules.join(",");
  };

  const handleSubmit = async () => {
    // Validation
    if (!fieldData.name?.trim()) {
      toast.error(t("Field name is required"));
      return;
    }

    if (!fieldData.type) {
      toast.error(t("Field type is required"));
      return;
    }

    // Check for duplicate field names (skip check if editing the same field)
    if (
      !editField &&
      containerFields.some((field) => field.name === fieldData.name)
    ) {
      toast.error(t("Field name already exists"));
      return;
    }

    // If editing, check if name changed and conflicts with another field
    if (editField && fieldData.name !== editField.name) {
      if (containerFields.some((field) => field.name === fieldData.name)) {
        toast.error(t("Field name already exists"));
        return;
      }
    }

    // Process enum values
    let processedEnumList: (string | number)[] = [];
    if (fieldData.type === "enum" && enumValues) {
      processedEnumList = enumValues
        .split("|")
        .map((v) => v.trim())
        .filter((v) => v.length > 0);
    }

    // Build population settings if applicable
    let populationSettings = undefined;
    if (
      fieldData.type === "objectId" ||
      fieldData.type === "objectIdArray"
    ) {
      try {
        populationSettings = buildPopulationSettings({
          fieldName: populationFieldName,
          populatedFields: populatedFields,
          displayFields: displayFields,
          inputSelectionField: inputSelectionField,
          displayLabel: displayLabel,
        });
      } catch (error) {
        toast.error(
          t(
            error instanceof Error
              ? error.message
              : "Complete all population settings fields",
          ),
        );
        return;
      }
    }

    // Build the field object
    const newField: Field = {
      name: fieldData.name,
      type: fieldData.type,
      tag: buildTagString(),
      unique: fieldData.unique || false,
      isSearchable: fieldData.isSearchable || false,
      isLoginCredential: fieldData.isLoginCredential || false,
      isAuditIdentity: fieldData.isAuditIdentity || false,
      isHashed: fieldData.isHashed || false,
      isForceDelete: fieldData.isForceDelete || false,
      enumList: processedEnumList.length > 0 ? processedEnumList : undefined,
      equation: equation?.trim() ? equation.trim() : undefined,
      children:
        canHaveChildFields && childFields.length > 0 ? childFields : undefined,
      objectSchemaName: fieldData.objectSchemaName,
      populationSettings: populationSettings,
    };

    const saved = await onAddField(newField);
    if (saved !== false) {
      handleClose();
    }
  };

  const handleClose = () => {
    // Reset form
    setFieldData({
      name: "",
      type: "string",
      tag: "",
      unique: false,
      isSearchable: true,
      isLoginCredential: false,
      isHashed: false,
      isForceDelete: false,
      enumList: [],
    });
    setValidationRules([]);
    setEnumValues("");
    setEquation("");
    setChildFields([]);
    resetChildFieldDraft();
    setPopulationFieldName("");
    setPopulatedFields([]);
    setDisplayFields([]);
    setInputSelectionField("");
    setDisplayLabel("");
    onClose();
  };

  const getAvailableRules = () => {
    const rules =
      VALIDATION_RULES[fieldData.type as keyof typeof VALIDATION_RULES] || [];
    return rules.map((rule) => ({
      value: rule,
      label: rule.charAt(0).toUpperCase() + rule.slice(1),
    }));
  };

  if (!isOpen) return null;

  const dialogTitle = editField
    ? t("Edit field: {{fieldName}}", { fieldName: editField.name })
    : t("Add field to {{containerName}} collection", {
        containerName: containerName || t("new"),
      });

  return (
    <WorkspaceDialog
      open={isOpen}
      onClose={handleClose}
      title={
        <span className="block break-all sm:break-normal">
          {dialogTitle}
        </span>
      }
      description={
        containerName ? (
          <span className="block break-all sm:break-normal">
            {t("Collection: {{containerName}}", { containerName })}
          </span>
        ) : undefined
      }
      size="large"
      layer="nested"
      bodyClassName="min-w-0"
      footer={
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <GenericButton variant="outline" onClick={handleClose}>
            {t("Cancel")}
          </GenericButton>
          <GenericButton onClick={handleSubmit} data-primary-action="true">
            {editField ? t("Update Field") : t("Add Field")}
          </GenericButton>
        </div>
      }
    >
      <div className="space-y-6">
        <section
          aria-labelledby="field-basic-heading"
          data-surface="plain"
          className="border-b border-ui-border pb-6"
        >
          <h3
            id="field-basic-heading"
            className="mb-4 text-base font-semibold text-ui-foreground"
          >
            {t("Basic information")}
          </h3>
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <TextInput
                label={t("Field Name")}
                type="text"
                value={fieldData.name || ""}
                onChange={(value: string) => handleFieldChange("name", value)}
                placeholder="e.g., firstName"
                requiredField={true}
              />
              <SelectInput
                label={t("Field Type")}
                value={
                  FIELD_TYPES.find((t) => t.value === fieldData.type) || null
                }
                onChange={(value) => {
                  const selectedValue = value as {
                    value: string;
                    label: string;
                  } | null;
                  const nextType = selectedValue?.value || "";
                  handleFieldChange("type", nextType);
                  if (nextType !== "object" && nextType !== "array") {
                    setChildFields([]);
                    resetChildFieldDraft();
                  }
                }}
                options={FIELD_TYPES}
                requiredField={true}
                // Add custom styles to ensure proper z-index
                customControlBackgroundColor="text-white"
              />
            </div>

            {/* Object Schema Name (for object/objectId/objectIdArray types) */}
            {(fieldData.type === "object" ||
              fieldData.type === "objectId" ||
              fieldData.type === "objectIdArray") && (
              <SelectInput
                label={t("Object Schema Name")}
                value={
                  containerOptions.find(
                    (opt) => opt.value === fieldData.objectSchemaName
                  ) || null
                }
                onChange={(value) => {
                  const selectedValue = value as {
                    value: string;
                    label: string;
                  } | null;
                  handleFieldChange(
                    "objectSchemaName",
                    selectedValue?.value || ""
                  );
                  // Set field name to match object schema name
                  if (selectedValue?.value) {
                    setPopulationFieldName(selectedValue.value);
                  }
                  // Reset population fields when schema changes
                  setPopulatedFields([]);
                  setDisplayFields([]);
                  setInputSelectionField("");
                }}
                options={containerOptions}
                placeholder={t("Select collection schema")}
                customControlBackgroundColor="text-white"
              />
            )}

            {/* Enum Values (for enum type) */}
            {fieldData.type === "enum" && (
              <div>
                <label className="block text-sm font-medium text-ui-foreground mb-2">
                  {t("Enum Values")}
                </label>
                <TextInput
                  type="text"
                  value={enumValues}
                  onChange={setEnumValues}
                  placeholder="red|green|blue|yellow"
                />
              </div>
            )}

            {/* Equation (for number types) */}
            {(fieldData.type === "int" || fieldData.type === "float") && (
              <div>
                <label className="block text-sm font-medium text-ui-foreground mb-2">
                  {t("Equation")}{" "}
                  <span className="text-xs text-ui-muted">
                    {t("(Optional)")}
                  </span>
                </label>
                <TextInput
                  type="text"
                  value={equation}
                  onChange={setEquation}
                  placeholder="e.g., quantity * price"
                />
                <p className="text-xs text-ui-muted mt-1">
                  {t(
                    "Define a formula to auto-calculate this field's value using other field names"
                  )}
                </p>
              </div>
            )}
          </div>
        </section>

            {/* Child Fields (for object/array types) */}
            {canHaveChildFields && (
              <section
                aria-labelledby="field-nested-heading"
                data-surface="plain"
                className="border-b border-ui-border pb-6"
              >
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3
                      id="field-nested-heading"
                      className="text-base font-semibold text-ui-foreground"
                    >
                      {t("Child Fields")}
                    </h3>
                    <p className="text-xs text-ui-muted mt-1">
                      {fieldData.type === "array"
                        ? t(
                            "Each child field describes one object inside this array"
                          )
                        : t("Child fields describe the nested object structure")}
                    </p>
                  </div>
                  {editingChildFieldIndex !== null && (
                    <GenericButton
                      variant="outline"
                      size="sm"
                      onClick={resetChildFieldDraft}
                    >
                      {t("Cancel Edit")}
                    </GenericButton>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-lg bg-ui-surface-subtle p-3">
                  <TextInput
                    label={t("Child Field Name")}
                    type="text"
                    value={childFieldDraft.name || ""}
                    onChange={(value: string) =>
                      handleChildFieldDraftChange("name", value)
                    }
                    placeholder="e.g., quantity"
                  />
                  <SelectInput
                    label={t("Child Field Type")}
                    value={
                      CHILD_FIELD_TYPES.find(
                        (option) => option.value === childFieldDraft.type
                      ) || null
                    }
                    onChange={(value) => {
                      const selectedValue = value as {
                        value: string;
                        label: string;
                      } | null;
                      handleChildFieldDraftChange(
                        "type",
                        selectedValue?.value || ""
                      );
                      if (!isObjectReferenceType(selectedValue?.value)) {
                        handleChildFieldDraftChange("objectSchemaName", "");
                      }
                      if (selectedValue?.value !== "enum") {
                        setChildEnumValues("");
                      }
                    }}
                    options={CHILD_FIELD_TYPES}
                    customControlBackgroundColor="text-white"
                  />
                  {isObjectReferenceType(childFieldDraft.type) && (
                    <SelectInput
                      label={t("Object Schema Name")}
                      value={
                        containerOptions.find(
                          (option) =>
                            option.value === childFieldDraft.objectSchemaName
                        ) || null
                      }
                      onChange={(value) => {
                        const selectedValue = value as {
                          value: string;
                          label: string;
                        } | null;
                        handleChildFieldDraftChange(
                          "objectSchemaName",
                          selectedValue?.value || ""
                        );
                      }}
                      options={containerOptions}
                      placeholder={t("Select collection schema")}
                      customControlBackgroundColor="text-white"
                    />
                  )}
                  <TextInput
                    label={t("Validation Tag")}
                    type="text"
                    value={childFieldDraft.tag || ""}
                    onChange={(value: string) =>
                      handleChildFieldDraftChange("tag", value)
                    }
                    placeholder="e.g., required,positive"
                  />
                  {childFieldDraft.type === "enum" && (
                    <TextInput
                      label={t("Enum Values")}
                      type="text"
                      value={childEnumValues}
                      onChange={setChildEnumValues}
                      placeholder="small|medium|large"
                    />
                  )}
                  <div>
                    <label className="block text-sm font-medium text-ui-foreground mb-2">
                      {t("Unique")}
                    </label>
                    <CheckSwitch
                      checked={childFieldDraft.unique || false}
                      onChange={() =>
                        handleChildFieldDraftChange(
                          "unique",
                          !childFieldDraft.unique
                        )
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ui-foreground mb-2">
                      {t("Searchable")}
                    </label>
                    <CheckSwitch
                      checked={childFieldDraft.isSearchable || false}
                      onChange={() =>
                        handleChildFieldDraftChange(
                          "isSearchable",
                          !childFieldDraft.isSearchable
                        )
                      }
                    />
                  </div>
                  <div className="col-span-2 flex justify-end">
                    <GenericButton
                      variant="outline"
                      size="sm"
                      onClick={handleSaveChildField}
                      iconLeft={<FiPlus size={12} />}
                    >
                      {editingChildFieldIndex === null
                        ? t("Add Child Field")
                        : t("Update Child Field")}
                    </GenericButton>
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  {childFields.map((childField, index) => (
                    <div
                      key={`${childField.name}-${index}`}
                      className="flex items-center justify-between rounded-lg border border-ui-border bg-white p-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-ui-foreground">
                            {childField.name}
                          </span>
                          <span className="rounded bg-ui-surface-subtle px-2 py-1 text-xs font-medium text-ui-foreground">
                            {childField.type}
                          </span>
                        </div>
                        {childField.tag && (
                          <p className="mt-1 text-xs text-ui-muted">
                            {t("Tag")}: {childField.tag}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <GenericButton
                          variant="outline"
                          size="sm"
                          onClick={() => handleEditChildField(index)}
                        >
                          {t("Edit")}
                        </GenericButton>
                        <button
                          type="button"
                          onClick={() => handleRemoveChildField(index)}
                          className="p-1.5 text-ui-danger hover:text-ui-danger"
                          title={t("Remove Child Field")}
                        >
                          <FiTrash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}

                  {childFields.length === 0 && (
                    <p className="text-sm text-ui-muted italic">
                      {t("No child fields added")}
                    </p>
                  )}
                </div>
              </section>
            )}

            {/* Field Properties */}
            <section
              aria-labelledby="field-advanced-heading"
              data-surface="plain"
              className="border-b border-ui-border pb-6"
            >
              <h3
                id="field-advanced-heading"
                className="mb-3 text-base font-semibold text-ui-foreground"
              >
                {t("Advanced properties")}
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-ui-foreground mb-2">
                    {t("Unique")}
                  </label>
                  <CheckSwitch
                    checked={fieldData.unique || false}
                    onChange={() =>
                      handleFieldChange("unique", !fieldData.unique)
                    }
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-ui-foreground mb-2">
                    {t("Searchable")}
                  </label>
                  <CheckSwitch
                    checked={fieldData.isSearchable || false}
                    onChange={() =>
                      handleFieldChange("isSearchable", !fieldData.isSearchable)
                    }
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-ui-foreground mb-2">
                    {t("Login Credential")}
                  </label>
                  <CheckSwitch
                    checked={fieldData.isLoginCredential || false}
                    onChange={() =>
                      handleFieldChange(
                        "isLoginCredential",
                        !fieldData.isLoginCredential
                      )
                    }
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-ui-foreground mb-2">
                    {t("Audit Identity")}
                  </label>
                  <CheckSwitch
                    checked={fieldData.isAuditIdentity || false}
                    onChange={() =>
                      handleFieldChange(
                        "isAuditIdentity",
                        !fieldData.isAuditIdentity
                      )
                    }
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-ui-foreground mb-2">
                    {t("Hashed")}
                  </label>
                  <CheckSwitch
                    checked={fieldData.isHashed || false}
                    onChange={() =>
                      handleFieldChange("isHashed", !fieldData.isHashed)
                    }
                  />
                </div>
              </div>
            </section>

            {/* Population Settings (for objectId/objectIdArray types) */}
            {(fieldData.type === "objectId" ||
              fieldData.type === "objectIdArray") &&
              fieldData.objectSchemaName && (
                <section
                  aria-labelledby="field-relationship-heading"
                  data-surface="plain"
                  className="border-b border-ui-border pb-6"
                >
                  <h3
                    id="field-relationship-heading"
                    className="mb-3 text-base font-semibold text-ui-foreground"
                  >
                    {t("Relationship and population")}
                  </h3>
                  <div className="space-y-4">
                    <TextInput
                      label={t(
                        "Field Name (Auto-populated from Object Schema Name)"
                      )}
                      type="text"
                      value={populationFieldName}
                      onChange={setPopulationFieldName}
                      placeholder="e.g., category"
                      isReadOnly={true}
                    />
                    <SelectInput
                      label={t("Populated Fields")}
                      value={selectedContainerFields.filter(
                        (field: { value: string; label: string }) =>
                          populatedFields.includes(field.value)
                      )}
                      onChange={(value) => {
                        if (Array.isArray(value)) {
                          setPopulatedFields(value.map((v: { value: string }) => v.value));
                        } else {
                          setPopulatedFields([]);
                        }
                      }}
                      options={selectedContainerFields}
                      placeholder={t("Select fields to populate")}
                      isMultiple={true}
                      customControlBackgroundColor="text-white"
                    />
                    <SelectInput
                      label={t("Display Fields")}
                      value={selectedContainerFields.filter(
                        (field: { value: string; label: string }) =>
                          displayFields.includes(field.value)
                      )}
                      onChange={(value) => {
                        if (Array.isArray(value)) {
                          setDisplayFields(value.map((v: { value: string }) => v.value));
                        } else {
                          setDisplayFields([]);
                        }
                      }}
                      options={selectedContainerFields}
                      placeholder={t("Select fields to display")}
                      isMultiple={true}
                      customControlBackgroundColor="text-white"
                    />
                    <SelectInput
                      label={t("Input Selection Field")}
                      value={
                        selectedContainerFields.find(
                          (field: { value: string; label: string }) =>
                            field.value === inputSelectionField
                        ) || null
                      }
                      onChange={(value) => {
                        const selectedValue = value as {
                          value: string;
                          label: string;
                        } | null;
                        setInputSelectionField(selectedValue?.value || "");
                      }}
                      options={selectedContainerFields}
                      placeholder={t("Select input selection field")}
                      customControlBackgroundColor="text-white"
                    />
                    <TextInput
                      label={t("Display Label")}
                      type="text"
                      value={displayLabel}
                      onChange={setDisplayLabel}
                      placeholder="e.g., Category Quantity"
                    />
                  </div>
                </section>
              )}

            {/* Validation Rules */}
            <section
              aria-labelledby="field-validation-heading"
              data-surface="plain"
              className="border-b border-ui-border pb-6 last:border-b-0 last:pb-0"
            >
              <div className="flex items-center justify-between mb-3">
                <h3
                  id="field-validation-heading"
                  className="text-base font-semibold text-ui-foreground"
                >
                  {t("Validation")}
                </h3>
                <GenericButton
                  variant="outline"
                  size="sm"
                  onClick={addValidationRule}
                  iconLeft={<FiPlus size={12} />}
                >
                  {t("Add Rule")}
                </GenericButton>
              </div>

              <div className="space-y-3">
                {validationRules.map((rule, index) => (
                  <div
                    key={index}
                    className="flex items-end space-x-2 p-3 bg-ui-surface-subtle rounded-lg"
                  >
                    <div className="flex-1">
                      <SelectInput
                        label={t("Rule Type")}
                        value={
                          getAvailableRules().find(
                            (o) => o.value === rule.type
                          ) || null
                        }
                        onChange={(value) => {
                          const selectedValue = value as {
                            value: string;
                            label: string;
                          } | null;
                          updateValidationRule(
                            index,
                            "type",
                            selectedValue?.value || ""
                          );
                        }}
                        options={getAvailableRules()}
                        placeholder={t("Select rule type")}
                      />
                    </div>

                    {/* Value field for rules that need values */}
                    {![
                      "required",
                      "email",
                      "phone",
                      "url",
                      "creditcard",
                      "alphanumeric",
                      "alpha",
                      "numeric",
                      "lowercase",
                      "uppercase",
                      "positive",
                      "negative",
                      "auto",
                    ].includes(rule.type) &&
                      rule.type && (
                        <div className="flex-1">
                          <TextInput
                            label={t("Value")}
                            type="text"
                            value={rule.value?.toString() || ""}
                            onChange={(value: string) =>
                              updateValidationRule(index, "value", value)
                            }
                            placeholder={
                              rule.type === "enum"
                                ? "red|green|blue"
                                : rule.type === "pattern"
                                ? "^[a-zA-Z]+$"
                                : rule.type.includes("Date")
                                ? "2023-01-01"
                                : "Value"
                            }
                          />
                        </div>
                      )}

                    <div className="flex-1">
                      <TextInput
                        label={t("Custom Message")}
                        type="text"
                        value={rule.message || ""}
                        onChange={(value: string) =>
                          updateValidationRule(index, "message", value)
                        }
                        placeholder={t("Custom error message")}
                      />
                    </div>

                    <GenericButton
                      variant="outline"
                      size="sm"
                      onClick={() => removeValidationRule(index)}
                      iconLeft={<FiTrash2 size={12} />}
                    ></GenericButton>
                  </div>
                ))}

                {validationRules.length === 0 && (
                  <p className="text-sm text-ui-muted italic">
                    {t("No validation rules added")}
                  </p>
                )}
              </div>
            </section>

            {/* Generated Tag Preview */}
            {validationRules.length > 0 && (
              <div className="border-t pt-4">
                <h4 className="text-sm font-medium text-ui-foreground mb-2">
                  {t("Generated Tag")}
                </h4>
                <div className="bg-ui-surface-subtle p-3 rounded-lg">
                  <code className="text-xs text-ui-foreground break-all">
                    {buildTagString() || t("No validation rules")}
                  </code>
                </div>
              </div>
            )}
      </div>
    </WorkspaceDialog>
  );
};
