import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  BookOpen,
  Upload,
  FileText,
  Trash2,
  Search,
  Sparkles,
  AlertCircle,
  Loader2,
  File,
} from "lucide-react";
import styles from "./RagDocuments.module.css";

/* ==========================================================================
   INTERNAL SERVICE LAYER 
   ========================================================================== */
const ragService = {
  BASE_URL: "http://localhost:3777",

  // Helper to get headers with token
  getHeaders() {
    const token = localStorage.getItem("token");
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  },

  async listDocuments() {
    const res = await fetch(
      `${this.BASE_URL}/api/rag/documents?t=${Date.now()}`,
      {
        headers: this.getHeaders(),
      },
    );
    if (!res.ok) throw new Error("Could not load documents.");
    const json = await res.json();
    return json.data || [];
  },

  async uploadPdf(file) {
    const formData = new FormData();
    formData.append("file", file);
    const token = localStorage.getItem("token");

    const res = await fetch(`${this.BASE_URL}/api/rag/documents`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    if (!res.ok) throw new Error("Upload failed.");
    return res.json();
  },

  async deleteDocument(documentId) {
    const res = await fetch(
      `${this.BASE_URL}/api/rag/documents/${documentId}`,
      {
        method: "DELETE",
        headers: this.getHeaders(),
      },
    );
    if (!res.ok) throw new Error("Deletion failed.");
    return res.json();
  },

  async searchInDocument(documentId, query) {
    const res = await fetch(
      `${this.BASE_URL}/api/rag/documents/${documentId}/search?query=${encodeURIComponent(query)}`,
      { headers: this.getHeaders() },
    );
    if (!res.ok) throw new Error("Search failed.");
    return res.json();
  },

  async queryDocument(documentId, query) {
    const res = await fetch(
      `${this.BASE_URL}/api/rag/documents/${documentId}/query`,
      {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({ query }),
      },
    );
    if (!res.ok) throw new Error("Could not get an answer.");
    return res.json();
  },

  async fetchPdfObjectUrl(documentId) {
    const token = localStorage.getItem("token");
    const res = await fetch(
      `${this.BASE_URL}/api/rag/documents/${documentId}/file`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (!res.ok) throw new Error("Failed to fetch PDF data.");
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },
};

/* ==========================================================================
   SUB-COMPONENT: RagAnswerBody 
   ========================================================================== */
const RagAnswerBody = ({ text }) => {
  if (!text) return null;

  const renderFormattedText = (rawText) => {
    const paragraphs = rawText.split("\n\n");
    return paragraphs.map((para, pIdx) => {
      const codeRegex = new RegExp(
        "(\\x60\\x60\\x60[\\s\\S]*?\\x60\\x60\\x60)",
        "g",
      );
      const parts = para.split(codeRegex);

      return (
        <p key={pIdx} className={styles.ragAnswerParagraph}>
          {parts.map((part, partIdx) => {
            if (
              part.startsWith("\x60\x60\x60") &&
              part.endsWith("\x60\x60\x60")
            ) {
              const codeContent = part.slice(3, -3).replace(/^[a-zA-Z]+\n/, "");
              return (
                <pre key={partIdx} className={styles.ragAnswerCodeBlock}>
                  <code>{codeContent}</code>
                </pre>
              );
            }

            let tokenized = [part];

            tokenized = tokenized.flatMap((t) => {
              if (typeof t !== "string") return t;
              const pieces = t.split(/\*\*(.*?)\*\*/g);
              return pieces.map((piece, idx) =>
                idx % 2 === 1 ? <strong key={idx}>{piece}</strong> : piece,
              );
            });

            tokenized = tokenized.flatMap((t) => {
              if (typeof t !== "string") return t;
              const pieces = t.split(/\[(.*?)\]/g);
              return pieces.map((piece, idx) => {
                if (idx % 2 === 1) {
                  return (
                    <span
                      key={idx}
                      className={styles.ragCitationBadge}
                      title={`Sourced from chunk section ${piece}`}
                    >
                      [{piece}]
                    </span>
                  );
                }
                return piece;
              });
            });

            return <span key={partIdx}>{tokenized}</span>;
          })}
        </p>
      );
    });
  };

  return (
    <div className={styles.ragAnswerBodyContainer}>
      {renderFormattedText(text)}
    </div>
  );
};

/* ==========================================================================
   MAIN DOMAIN PAGE: RagDocuments
   ========================================================================== */
export default function RagDocuments() {
  const [documents, setDocuments] = useState([]);
  const [isLibraryLoading, setIsLibraryLoading] = useState(true);
  const [libraryError, setLibraryError] = useState(null);

  const [selectedUploadFile, setSelectedUploadFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef(null);

  const [activeDocument, setActiveDocument] = useState(null);
  const [activeTab, setActiveTab] = useState("preview");

  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);
  const [isPdfLoading, setIsPdfLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);

  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [aiError, setAiError] = useState(null);

  /* ==========================================================================
     STABILIZED HANDLERS & MEMOIZED ACTIONS
     ========================================================================== */

  const fetchLibrary = useCallback(async () => {
    setIsLibraryLoading(true);
    setLibraryError(null);
    try {
      const data = await ragService.listDocuments();
      setDocuments(data);
    } catch (err) {
      console.error(err);
      setLibraryError("Could not load documents.");
    } finally {
      setIsLibraryLoading(false);
    }
  }, []);

  const silentRefreshLibrary = useCallback(async () => {
    try {
      const data = await ragService.listDocuments();
      setDocuments(data);
      if (activeDocument) {
        const matchingDoc = data.find(
          (d) => d.document_id === activeDocument.document_id,
        );
        if (matchingDoc && matchingDoc.status !== activeDocument.status) {
          setActiveDocument(matchingDoc);
        }
      }
    } catch (err) {
      console.error("Background refresh loop failed:", err);
    }
  }, [activeDocument]);

  const cleanPdfBlob = useCallback(() => {
    setPdfBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  const loadPdfBlob = useCallback(async (docId) => {
    setIsPdfLoading(true);
    try {
      const objectUrl = await ragService.fetchPdfObjectUrl(docId);
      setPdfBlobUrl(objectUrl);
    } catch (err) {
      console.error(err);
    } finally {
      setIsPdfLoading(false);
    }
  }, []);

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedUploadFile(e.target.files[0]);
    }
  };

  const triggerUploadEngine = async () => {
    if (!selectedUploadFile) return;
    setIsUploading(true);
    try {
      await ragService.uploadPdf(selectedUploadFile);
      setSelectedUploadFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await fetchLibrary();
    } catch (err) {
      console.error(err);
      alert(err.message || "File upload processing failed.");
    } finally {
      setIsUploading(false);
    }
  };

  const triggerDeleteEngine = async (e, docId) => {
    e.stopPropagation();
    if (
      !confirm(
        "Are you sure you want to completely delete this indexed workspace document?",
      )
    )
      return;
    try {
      await ragService.deleteDocument(docId);
      if (activeDocument && activeDocument.document_id === docId) {
        setActiveDocument(null);
      }
      setDocuments((prev) => prev.filter((doc) => doc.document_id !== docId));
    } catch (err) {
      console.error(err);
      alert(err.message || "Failed to request extraction deletion.");
    }
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim() || !activeDocument) return;
    setIsSearching(true);
    setSearchError(null);
    setSearchResults([]);
    try {
      const results = await ragService.searchInDocument(
        activeDocument.document_id,
        searchQuery,
      );
      setSearchResults(results);
    } catch (err) {
      console.error(err);
      setSearchError("Search failed.");
    } finally {
      setIsSearching(false);
    }
  };

  const handleAiAskSubmit = async (e) => {
    e.preventDefault();
    if (!aiQuestion.trim() || !activeDocument) return;
    setIsAsking(true);
    setAiError(null);
    setAiAnswer("");
    try {
      const res = await ragService.queryDocument(
        activeDocument.document_id,
        aiQuestion,
      );
      setAiAnswer(res.answer);
    } catch (err) {
      console.error(err);
      setAiError("Could not get an answer.");
    } finally {
      setIsAsking(false);
    }
  };

  const formatByteSize = (bytes) => {
    if (!bytes) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  /* ==========================================================================
     LIFECYCLE SIDE EFFECTS 
     ========================================================================== */

  useEffect(() => {
    const handler = setTimeout(() => {
      fetchLibrary();
    }, 0);
    return () => clearTimeout(handler);
  }, [fetchLibrary]);

  useEffect(() => {
    const hasProcessingDocs = documents.some(
      (doc) => doc.status === "processing",
    );
    if (!hasProcessingDocs) return;

    const intervalId = setInterval(() => {
      silentRefreshLibrary();
    }, 4000);

    return () => clearInterval(intervalId);
  }, [documents, silentRefreshLibrary]);

  useEffect(() => {
    if (!activeDocument || activeDocument.status !== "ready") {
      const handler = setTimeout(() => {
        cleanPdfBlob();
      }, 0);
      return () => clearTimeout(handler);
    }

    const handler = setTimeout(() => {
      loadPdfBlob(activeDocument.document_id);
    }, 0);
    return () => clearTimeout(handler);
  }, [activeDocument, cleanPdfBlob, loadPdfBlob]);

  useEffect(() => {
    return () => {
      setPdfBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, []);

  /* ==========================================================================
     UI RENDER TEMPLATE
     ========================================================================= */
  return (
    <div className={styles.pageWrapper}>
      <header className={styles.headerBanner}>
        <span className={styles.overlineLabel}>KNOWLEDGE BASE</span>
        <h1 className={styles.mainTitle}>Private PDF Library</h1>
        <p className={styles.descriptionText}>
          Upload study or reference PDFs to your own workspace. Each file is
          indexed for semantic search and optional AI answers that cite passages
          from that document only.
        </p>
      </header>

      {libraryError && (
        <div className={styles.ragAlertBanner}>
          <AlertCircle className={styles.btnIconLeft} />
          <span>{libraryError}</span>
        </div>
      )}

      <div className={styles.layoutGrid}>
        <aside className={styles.columnLibrary}>
          <div className={styles.libraryCardHeader}>
            <h2 className={styles.libraryBlockTitle}>Library</h2>
            <p className={styles.libraryBlockSubtitle}>
              Add PDFs here. Processing runs once per upload.
            </p>
          </div>

          <div className={styles.uploadDropzone}>
            <p className={styles.uploadConstraints}>Accepted format: PDF.</p>

            <div className={styles.uploadActionRow}>
              <button
                type="button"
                className={styles.btnSecondaryAction}
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
              >
                <File className={styles.btnIconLeft} />
                Choose file
              </button>

              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="application/pdf"
                className={styles.hiddenNativeInput}
              />

              <button
                type="button"
                className={styles.btnPrimaryOrange}
                disabled={!selectedUploadFile || isUploading}
                onClick={triggerUploadEngine}
              >
                <Upload className={styles.btnIconLeft} />
                {isUploading ? "Uploading..." : "Upload"}
              </button>
            </div>

            {selectedUploadFile && (
              <div className={styles.selectedFileInfobar}>
                <FileText className={styles.fileInfoIcon} />
                <span
                  className={styles.fileInfoName}
                  title={selectedUploadFile.name}
                >
                  {selectedUploadFile.name}
                </span>
                <span className={styles.fileInfoSize}>
                  {formatByteSize(selectedUploadFile.size)}
                </span>
              </div>
            )}
          </div>

          <div className={styles.libraryItemsListWrapper}>
            {isLibraryLoading ? (
              <div className={styles.libraryStatusBlock}>
                <Loader2
                  className={`${styles.spinAnimation} ${styles.btnIconLeft}`}
                />
                <span>Loading library...</span>
              </div>
            ) : documents.length === 0 ? (
              <div className={styles.libraryStatusBlock}>
                <p>Your library is empty. Upload a PDF to start.</p>
              </div>
            ) : (
              <div className={styles.libraryVerticalStack}>
                {documents.map((doc) => {
                  const isActive =
                    activeDocument?.document_id === doc.document_id;
                  const isProcessing = doc.status === "processing";
                  const isFailed = doc.status === "failed";

                  let combinedCardClasses = `${styles.documentCardItem}`;
                  if (isActive)
                    combinedCardClasses += ` ${styles.cardStateActive}`;
                  if (isFailed)
                    combinedCardClasses += ` ${styles.cardStateFailed}`;

                  return (
                    <div
                      key={doc.document_id}
                      className={combinedCardClasses}
                      onClick={() => setActiveDocument(doc)}
                    >
                      <div className={styles.docMetaLayout}>
                        <span
                          className={styles.docDisplayTitle}
                          title={doc.title}
                        >
                          {doc.title}
                        </span>

                        <div className={styles.docBadgeRow}>
                          {isProcessing && (
                            <span
                              className={`${styles.statusBadge} ${styles.badgeProcessing}`}
                            >
                              PROCESSING
                            </span>
                          )}
                          {isFailed && (
                            <span
                              className={`${styles.statusBadge} ${styles.badgeFailed}`}
                              title={doc.error_message}
                            >
                              FAILED
                            </span>
                          )}
                          {doc.status === "ready" && (
                            <span
                              className={`${styles.statusBadge} ${styles.badgeReady}`}
                            >
                              READY
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        className={styles.btnTrashDelete}
                        title="Delete document"
                        onClick={(e) => triggerDeleteEngine(e, doc.document_id)}
                      >
                        <Trash2 style={{ width: "15px", height: "15px" }} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        <main className={styles.columnWorkspace}>
          {!activeDocument ? (
            <div className={styles.workspaceEmptyStateCard}>
              <BookOpen className={styles.emptyStateIcon} />
              <p>Choose a document from the library to open the tools panel.</p>
            </div>
          ) : activeDocument.status === "processing" ? (
            <div className={styles.workspaceEmptyStateCard}>
              <Loader2
                className={`${styles.emptyStateIcon} ${styles.spinAnimation}`}
              />
              <p>This document is currently processing...</p>
            </div>
          ) : activeDocument.status === "failed" ? (
            <div className={styles.workspaceEmptyStateCard}>
              <AlertCircle
                className={styles.emptyStateIcon}
                style={{ color: "#ef4444" }}
              />
              <p>
                The compilation framework failed parsing this workspace file.
              </p>
            </div>
          ) : (
            <div className={styles.workspaceActiveInterfaceBlock}>
              <div className={styles.workspaceNavigationTabsBar}>
                <button
                  type="button"
                  className={`${styles.tabToggleBtn} ${activeTab === "preview" ? styles.tabToggleActive : ""}`}
                  onClick={() => setActiveTab("preview")}
                >
                  <FileText style={{ width: "16px", height: "16px" }} />
                  Preview View
                </button>
                <button
                  type="button"
                  className={`${styles.tabToggleBtn} ${activeTab === "search" ? styles.tabToggleActive : ""}`}
                  onClick={() => setActiveTab("search")}
                >
                  <Search style={{ width: "16px", height: "16px" }} />
                  Semantic Search
                </button>
                <button
                  type="button"
                  className={`${styles.tabToggleBtn} ${activeTab === "ai" ? styles.tabToggleActive : ""}`}
                  onClick={() => setActiveTab("ai")}
                >
                  <Sparkles style={{ width: "16px", height: "16px" }} />
                  Ask with AI
                </button>
              </div>

              <div className={styles.workspaceTabDisplayPanel}>
                {activeTab === "preview" && (
                  <div className={styles.panelSubviewWrapper}>
                    <h3 className={styles.panelMainHeading}>Reader</h3>

                    <div className={styles.pdfViewerFrameSandbox}>
                      {isPdfLoading ? (
                        <div className={styles.frameFallbackBlock}>
                          <Loader2
                            className={styles.spinAnimation}
                            style={{ color: "var(--rag-orange)" }}
                          />
                          <span>Loading document preview...</span>
                        </div>
                      ) : pdfBlobUrl ? (
                        <iframe
                          src={pdfBlobUrl}
                          title={activeDocument.title}
                          className={styles.nativePdfIframeElement}
                        />
                      ) : (
                        <div className={styles.frameFallbackBlock}>
                          <AlertCircle style={{ color: "#ef4444" }} />
                          <span>Failed to render Document.</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === "search" && (
                  <div className={styles.panelSubviewWrapper}>
                    <h3 className={styles.panelMainHeading}>Semantic search</h3>

                    <form
                      onSubmit={handleSearchSubmit}
                      className={styles.panelActionForm}
                    >
                      <div className={styles.formInputGroup}>
                        <input
                          type="text"
                          className={styles.formTextInputField}
                          placeholder="Describe the topic you are looking for..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                        />
                      </div>
                      <button
                        type="submit"
                        className={styles.btnPrimaryOrange}
                        disabled={isSearching || !searchQuery.trim()}
                      >
                        {isSearching ? (
                          <Loader2
                            className={`${styles.spinAnimation} ${styles.btnIconLeft}`}
                          />
                        ) : (
                          <Search className={styles.btnIconLeft} />
                        )}
                        Search
                      </button>
                    </form>

                    {searchError && (
                      <div className={styles.ragAlertBanner}>{searchError}</div>
                    )}

                    <div className={styles.searchResultsOutputScrollMatrix}>
                      {searchResults.map((chunk, index) => (
                        <div
                          key={index}
                          className={styles.chunkExcerptItemCard}
                        >
                          <span className={styles.chunkIndexBadge}>
                            Match #{index + 1}
                          </span>
                          <p className={styles.chunkRawContentText}>
                            "{chunk.content || chunk.text}"
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === "ai" && (
                  <div className={styles.panelSubviewWrapper}>
                    <h3 className={styles.panelMainHeading}>Ask with AI</h3>

                    <form
                      onSubmit={handleAiAskSubmit}
                      className={styles.panelActionForm}
                    >
                      <div className={styles.formInputGroup}>
                        <textarea
                          rows={3}
                          className={`${styles.formTextInputField} ${styles.textareaResizable}`}
                          placeholder="Ask anything about the document..."
                          value={aiQuestion}
                          onChange={(e) => setAiQuestion(e.target.value)}
                        />
                      </div>
                      <button
                        type="submit"
                        className={styles.btnPrimaryOrange}
                        disabled={isAsking || !aiQuestion.trim()}
                      >
                        {isAsking ? (
                          <Loader2
                            className={`${styles.spinAnimation} ${styles.btnIconLeft}`}
                          />
                        ) : (
                          <Sparkles className={styles.btnIconLeft} />
                        )}
                        Ask AI
                      </button>
                    </form>

                    {aiError && (
                      <div className={styles.ragAlertBanner}>{aiError}</div>
                    )}

                    {aiAnswer && (
                      <div className={styles.aiResolvedAnswerPanelBox}>
                        <h4 className={styles.responseTitleHeading}>
                          Response
                        </h4>
                        <RagAnswerBody text={aiAnswer} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
