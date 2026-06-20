// /* ==========================================================================
//    INTERNAL SERVICE LAYER 
//    ========================================================================== */
// const BACKEND_URL = "http://localhost:3777";

// const ragService = {
//   getHeaders() {
//     const token = localStorage.getItem("token");
//     return {
//       "Content-Type": "application/json",
//       Authorization: `Bearer ${token}`,
//     };
//   },

//   async listDocuments() {
//     const res = await fetch(`${BACKEND_URL}/api/rag/documents`, {
//       headers: this.getHeaders(),
//     });

//     const json = await res.json();

//     // Debug: View exactly what the server returned
//     console.log("API Response:", json);

//     if (!res.ok) throw new Error("Could not load documents.");

//     // If json is the array, return json. If it's wrapped in { data: [...] }, return json.data
//     return json.data || json;
//   },

//   async uploadPdf(file) {
//     const formData = new FormData();
//     formData.append("file", file);
//     const token = localStorage.getItem("token");

//     // Note: Do not manually set Content-Type here; let the browser set the boundary
//     const res = await fetch(`${BACKEND_URL}/api/rag/documents`, {
//       method: "POST",
//       headers: { Authorization: `Bearer ${token}` },
//       body: formData,
//     });
//     if (!res.ok) throw new Error("Upload failed.");
//     return res.json();
//   },

//   async deleteDocument(documentId) {
//     const res = await fetch(`${BACKEND_URL}/api/rag/documents/${documentId}`, {
//       method: "DELETE",
//       headers: this.getHeaders(),
//     });
//     if (!res.ok) throw new Error("Deletion failed.");
//     return res.json();
//   },

//   async searchInDocument(documentId, query) {
//     const res = await fetch(
//       `${BACKEND_URL}/api/rag/documents/${documentId}/search?query=${encodeURIComponent(query)}`,
//       { headers: this.getHeaders() },
//     );
//     if (!res.ok) throw new Error("Search failed.");
//     return res.json();
//   },

//   async queryDocument(documentId, query) {
//     const res = await fetch(
//       `${BACKEND_URL}/api/rag/documents/${documentId}/query`,
//       {
//         method: "POST",
//         headers: this.getHeaders(),
//         body: JSON.stringify({ query }),
//       },
//     );
//     if (!res.ok) throw new Error("Could not get an answer.");
//     return res.json();
//   },

//   async fetchPdfObjectUrl(documentId) {
//     const token = localStorage.getItem("token");
//     const res = await fetch(
//       `${BACKEND_URL}/api/rag/documents/${documentId}/file`,
//       {
//         headers: { Authorization: `Bearer ${token}` },
//       },
//     );
//     if (!res.ok) throw new Error("Failed to fetch PDF data.");
//     const blob = await res.blob();
//     return URL.createObjectURL(blob);
//   },
// };
