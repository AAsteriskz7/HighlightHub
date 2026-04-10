document.addEventListener('DOMContentLoaded', () => {
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('video-input');
    const submitBtn = document.getElementById('submit-btn');
    const uploadForm = document.getElementById('upload-form');
    const loadingDiv = document.getElementById('loading');
    const resultsSection = document.getElementById('results');
    const originalVideo = document.getElementById('original-video');
    const processedVideo = document.getElementById('processed-video');

    let selectedFile = null;

    // Handle drag and drop
    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        
        if (e.dataTransfer.files.length) {
            handleFileSelect(e.dataTransfer.files[0]);
        }
    });

    // Handle click to browse
    dropZone.addEventListener('click', () => {
        fileInput.click();
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length) {
            handleFileSelect(e.target.files[0]);
        }
    });

    function handleFileSelect(file) {
        if (!file.type.startsWith('video/')) {
            alert('Please select a valid video file.');
            return;
        }
        
        selectedFile = file;
        dropZone.innerHTML = `<span class="upload-icon">✅</span><p>Selected: ${file.name}</p>`;
        submitBtn.disabled = false;
    }

    // Handle form submission
    uploadForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        if (!selectedFile) return;

        // UI State: Loading
        submitBtn.disabled = true;
        loadingDiv.classList.remove('hidden');
        resultsSection.classList.add('hidden');

        try {
            const formData = new FormData();
            formData.append('file', selectedFile);

            const response = await fetch('/convert', {
                method: 'POST',
                body: formData
            });

            const data = await response.json();

            if (!response.ok) {
                alert(`Error: ${data.error || 'Failed to process video'}`);
                resetUI();
                return;
            }
            
            const jobId = data.job_id;
            pollStatus(jobId);

        } catch (error) {
            console.error('Error:', error);
            alert('An error occurred during upload or processing.');
            resetUI();
        }
    });

    async function pollStatus(jobId) {
        try {
            const res = await fetch(`/status/${jobId}`);
            if (!res.ok) {
                console.error("Job not found.");
                resetUI();
                return;
            }
            const data = await res.json();
            
            if (data.status === 'completed') {
                // UI State: Success
                originalVideo.src = data.original_video_url;
                processedVideo.src = data.processed_video_url;
                
                resultsSection.classList.remove('hidden');
                resultsSection.scrollIntoView({ behavior: 'smooth' });
                resetUI();
            } else if (data.status === 'failed') {
                alert(`Error during processing: ${data.error}`);
                resetUI();
            } else {
                // Keep polling
                setTimeout(() => pollStatus(jobId), 1500);
            }
        } catch (err) {
            console.error(err);
            resetUI();
        }
    }

    function resetUI() {
        submitBtn.disabled = false;
        loadingDiv.classList.add('hidden');
    }
});
