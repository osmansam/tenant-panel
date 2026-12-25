import { useId, useRef, useState } from "react";
import { useModalFocus } from "../../hooks/useModalFocus";
import { useTranslation } from "react-i18next";
import { ComponentBlock } from "../../types/page";
import { useUploadExcel } from "../../utils/api/container";
import { createRuntimeId } from "../../utils/pageBindings";
import { GenericButton } from "../panelComponents/FormElements/GenericButton";
import { Input } from "../ui";
import { logger } from "../../utils/logger";

interface CellExcelUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (schemaName: string, component: ComponentBlock) => void;
  mode: "cell" | "tab";
}

export function CellExcelUploadModal({
  isOpen,
  onClose,
  onSuccess,
  mode,
}: CellExcelUploadModalProps) {
  const { t } = useTranslation();
  const { uploadExcel, isUploading } = useUploadExcel();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [schemaName, setSchemaName] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useModalFocus(dialogRef, isOpen, () => { if (!isUploading) handleClose(); });

  if (!isOpen) return null;

  const handleFileSelect = (file: File) => {
    if (
      file &&
      (file.type ===
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
        file.type === "application/vnd.ms-excel" ||
        file.name.endsWith(".xlsx") ||
        file.name.endsWith(".xls"))
    ) {
      setSelectedFile(file);

      // Auto-generate schema name from file name if not set
      if (!schemaName) {
        const nameWithoutExt = file.name.replace(/\.(xlsx|xls)$/i, "");
        const sanitized = nameWithoutExt
          .replace(/[^a-zA-Z0-9\s]/g, "")
          .replace(/\s+/g, "_")
          .toLowerCase();
        setSchemaName(sanitized);
      }
    } else {
      alert(t("Please select a valid Excel file (.xlsx or .xls)"));
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFileSelect(files[0]);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFileSelect(files[0]);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile || !schemaName.trim()) {
      alert(t("Please select a file and provide a schema name"));
      return;
    }

    try {
      await uploadExcel({
        file: selectedFile,
        schemaName: schemaName.trim(),
      });

      // Create table component with the schema
      const tableComponent: ComponentBlock = {
        id: createRuntimeId("cmp"),
        type: "table",
        order: 1,
        dataBinding: {
          kind: "schema",
          schemaName: schemaName.trim(),
        },
      };

      // Call success callback with schema name and component
      onSuccess(schemaName.trim(), tableComponent);

      // Reset form
      setSelectedFile(null);
      setSchemaName("");
      onClose();
    } catch (error) {
      logger.error("Excel upload failed:", error);
      alert(t("Failed to upload Excel file. Please try again."));
    }
  };

  const handleClose = () => {
    setSelectedFile(null);
    setSchemaName("");
    onClose();
  };

  return (
    <div data-modal-layer="120" className="fixed inset-0 z-[120] flex items-center justify-center">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="max-h-[90dvh] overflow-y-auto rounded-ui-xl border border-ui-border bg-ui-surface p-6 shadow-ui-dialog w-[calc(100vw-2rem)] max-w-md">
        <div className="flex justify-between items-center mb-4">
          <h2 id={titleId} className="text-base font-semibold">
            {mode === "cell"
              ? t("Upload Excel to Cell")
              : t("Upload Excel as Tab")}
          </h2>
          <button
            aria-label={t("Close Excel upload")}
            onClick={handleClose}
            className="ui-focus-ring -mr-1 flex size-8 items-center justify-center rounded-ui-md text-ui-muted transition-colors hover:bg-ui-surface-subtle hover:text-ui-foreground"
            disabled={isUploading}
          >
            <svg
              className="size-[18px]"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <div className="space-y-4">
          {/* File Drop Zone */}
          <div
            role="button"
            tabIndex={0}
            aria-label={t("Upload Excel file")}
            className={`border border-dashed rounded-ui-lg px-6 py-8 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-focus ${
              isDragging
                ? "border-ui-primary bg-ui-active-subtle"
                : "border-ui-border-hover bg-ui-page hover:border-ui-border-strong"
            }`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
          >
            <Input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileInputChange}
              className="hidden"
              disabled={isUploading}
            />

            {selectedFile ? (
              <div className="space-y-2">
                <svg
                  className="size-7 mx-auto text-ui-success"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
                <p className="text-sm font-medium text-ui-foreground">
                  {selectedFile.name}
                </p>
                <p className="text-xs text-ui-muted">
                  {(selectedFile.size / 1024).toFixed(2)} KB
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedFile(null);
                  }}
                  className="ui-focus-ring rounded-ui-sm px-1 text-xs font-medium text-ui-danger hover:underline"
                  disabled={isUploading}
                >
                  {t("Remove")}
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <svg
                  className="size-7 mx-auto text-ui-muted"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                  />
                </svg>
                <p className="text-sm font-medium text-ui-foreground">
                  {t("Drag and drop your Excel file here")}
                </p>
                <p className="text-xs text-ui-muted">
                  {t("or click to browse")}
                </p>
                <p className="text-xs text-ui-placeholder">
                  {t("Supported formats: .xlsx, .xls")}
                </p>
              </div>
            )}
          </div>

          {/* Schema Name Input */}
          <div>
            <label className="block text-[13px] font-medium text-ui-foreground mb-2">
              {t("Schema Name")} <span className="text-ui-danger">*</span>
            </label>
            <Input
              type="text"
              value={schemaName}
              onChange={(e) => setSchemaName(e.target.value)}
              placeholder={t("Enter schema name")}
              className="w-full"
              disabled={isUploading}
            />
            <p className="text-xs leading-5 text-ui-muted mt-1.5">
              {mode === "cell"
                ? t(
                    "A table with this schema will be added to the cell automatically"
                  )
                : t("A tab with this name will be created with a table inside")}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end gap-2 pt-2">
            <GenericButton
              onClick={handleClose}
              variant="outline"
              disabled={isUploading}
            >
              {t("Cancel")}
            </GenericButton>
            <GenericButton
              onClick={handleUpload}
              variant="primary"
              disabled={!selectedFile || !schemaName.trim() || isUploading}
            >
              {isUploading ? t("Uploading...") : t("Upload & Add")}
            </GenericButton>
          </div>
        </div>
      </div>
    </div>
  );
}
