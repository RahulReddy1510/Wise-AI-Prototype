export function CameraPreview({ videoRef, status }) {
  return (
    <div className="camera-shell">
      <video ref={videoRef} className="camera-preview" muted playsInline />
      <div className="camera-overlay">
        <div className="face-guide" />
      </div>
      <div className={`status-pill ${status}`}>{statusLabel(status)}</div>
    </div>
  );
}

function statusLabel(status) {
  if (status === "running") return "Scanning";
  if (status === "starting") return "Starting camera";
  if (status === "complete") return "Complete";
  return "Idle";
}
