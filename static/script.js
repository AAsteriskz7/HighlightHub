document.addEventListener('DOMContentLoaded', () => {
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('video-input');
    const submitBtn = document.getElementById('submit-btn');
    const loading = document.getElementById('loading');
    const results = document.getElementById('results');
    const origVid = document.getElementById('original-video');
    const procVid = document.getElementById('processed-video');

    dropZone.onclick = () => fileInput.click();
    fileInput.onchange = (e) => { 
        if (e.target.files[0]) { 
            window.selectedFile = e.target.files[0]; 
            dropZone.innerHTML = `✅ ${window.selectedFile.name}`; 
            submitBtn.disabled = false; 
        }
    };

    document.getElementById('upload-form').onsubmit = async (e) => {
        e.preventDefault();
        loading.classList.remove('hidden');
        results.classList.add('hidden');
        let fd = new FormData(); fd.append('file', window.selectedFile);
        let res = await fetch('/convert', { method: 'POST', body: fd });
        let data = await res.json();
        poll(data.job_id);
    };

    async function poll(id) {
        let res = await fetch(`/status/${id}`);
        let data = await res.json();
        if (data.status === 'completed') {
            origVid.src = data.original_video_url;
            procVid.src = data.processed_video_url;
            results.classList.remove('hidden');
            loading.classList.add('hidden');
            results.scrollIntoView({ behavior: 'smooth' });
        } else if (data.status === 'failed') {
            alert('Processing failed: ' + data.error);
            loading.classList.add('hidden');
        } else { setTimeout(() => poll(id), 1500); }
    }
});
