/* =========================================
   1. KONFIGURASI & STATE
   ========================================= */
let currentFruit = 'pisang'; // pisang | anggur
const K_NEIGHBORS = 5;       // Jumlah tetangga untuk KNN

// Element References
const fileInput = document.getElementById('file-input');
const dropArea = document.getElementById('drop-area');
const previewContainer = document.getElementById('preview-container');
const resultBox = document.getElementById('result-box');
const imagePreview = document.getElementById('image-preview');
const canvas = document.getElementById('canvas-process');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const video = document.getElementById('video-feed');
const cameraModal = document.getElementById('camera-modal');

/* =========================================
   2. DATASET (DATA LATIH)
   f: [Hue (0-1), Saturation (0-1), Value (0-1)]
   ========================================= */

// --- DATASET PISANG ---
const dataPisang = [
    { f: [0.28, 0.70, 0.60], l: "Mentah", note: "Hijau Keras (Asam)" },
    { f: [0.30, 0.65, 0.65], l: "Mentah", note: "Hijau Pekat" },
    { f: [0.25, 0.60, 0.70], l: "Mentah", note: "Hijau Muda" },
    
    { f: [0.15, 0.85, 0.90], l: "Matang", note: "Kuning Sempurna (Optimal)" },
    { f: [0.13, 0.80, 0.85], l: "Matang", note: "Kuning Manis" },
    { f: [0.16, 0.75, 0.88], l: "Matang", note: "Kuning Cerah" },

    { f: [0.10, 0.60, 0.50], l: "Terlalu Matang", note: "Mulai Berbintik Cokelat" },
    { f: [0.08, 0.55, 0.40], l: "Busuk", note: "Cokelat Dominan/Lembek" },
    { f: [0.11, 0.50, 0.35], l: "Busuk", note: "Hitam Dominan" }
];

// --- DATASET ANGGUR (DIPISAHKAN BERDASARKAN WARNA DASAR) ---
const dataAnggur = [
    // ANGGUR HIJAU
    { f: [0.25, 0.55, 0.80], l: "Mentah Hijau", note: "Hijau Cerah, Asam" },
    { f: [0.22, 0.60, 0.75], l: "Mentah Hijau", note: "Hijau Pekat" },
    
    { f: [0.20, 0.30, 0.90], l: "Matang Hijau", note: "Kuning Kehijauan (Manis)" },
    { f: [0.18, 0.35, 0.85], l: "Matang Hijau", note: "Hijau Pucat (Optimal)" },

    { f: [0.15, 0.25, 0.60], l: "Busuk Hijau", note: "Kuning Kecokelatan" },


    // ANGGUR MERAH/UNGU
    { f: [0.28, 0.50, 0.60], l: "Mentah Merah", note: "Merah Kebiruan (Asam)" },
    
    { f: [0.85, 0.60, 0.40], l: "Matang Merah", note: "Ungu Gelap (Optimal)" }, // Ungu (sekitar 300deg -> 0.83)
    { f: [0.90, 0.70, 0.45], l: "Matang Merah", note: "Merah Keunguan" },
    { f: [0.95, 0.65, 0.50], l: "Matang Merah", note: "Merah Pekat (Optimal)" }, 
    { f: [0.02, 0.70, 0.50], l: "Matang Merah", note: "Merah di Ujung Spektrum" }, 

    { f: [0.10, 0.30, 0.25], l: "Busuk Merah", note: "Keriput Cokelat" }, 
    { f: [0.00, 0.20, 0.20], l: "Busuk Merah", note: "Hitam Berjamur" }
];

/* =========================================
   3. LOGIKA UI & INTERAKSI
   ========================================= */

// Scroll Smooth
function scrollToScanner() {
    document.getElementById('scanner-section').scrollIntoView({ behavior: 'smooth' });
}

// Ganti Mode Buah
window.setFruitMode = function(fruit) {
    currentFruit = fruit;
    document.getElementById('btn-pisang').className = fruit === 'pisang' ? 'switch-btn active' : 'switch-btn';
    document.getElementById('btn-anggur').className = fruit === 'anggur' ? 'switch-btn active' : 'switch-btn';
    resetApp();
}

// Handle Upload File
fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) processImage(e.target.files[0]);
});

function processImage(source) {
    const reader = new FileReader();
    reader.onload = function(event) {
        imagePreview.src = event.target.result;
        dropArea.style.display = 'none';
        previewContainer.style.display = 'block';
        
        imagePreview.onload = () => analyzeMaturity();
    }
    reader.readAsDataURL(source);
}

window.resetApp = function() {
    fileInput.value = "";
    dropArea.style.display = 'block';
    previewContainer.style.display = 'none';
    resultBox.style.display = 'none';
    document.getElementById('accuracy-bar').style.width = `0%`;
}

/* =========================================
   4. LOGIKA KAMERA (WEBCAM)
   ========================================= */
let stream = null;

window.openCamera = async function() {
    try {
        stream = await navigator.mediaDevices.getUserMedia({ 
            video: { facingMode: "environment" } 
        });
        video.srcObject = stream;
        cameraModal.style.display = 'flex';
    } catch (err) {
        alert("Tidak dapat mengakses kamera. Pastikan izin diberikan.");
    }
}

window.closeCamera = function() {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }
    cameraModal.style.display = 'none';
}

window.capturePhoto = function() {
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = video.videoWidth;
    tempCanvas.height = video.videoHeight;
    tempCanvas.getContext('2d').drawImage(video, 0, 0);
    
    tempCanvas.toBlob(blob => {
        processImage(blob);
        closeCamera();
    }, 'image/jpeg');
}

/* =========================================
   5. IMAGE PROCESSING & KNN LOGIC
   ========================================= */

function analyzeMaturity() {
    canvas.width = 150; 
    canvas.height = 150;
    ctx.drawImage(imagePreview, 0, 0, 150, 150);
    
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;
    
    let totalH = 0, totalS = 0, totalV = 0;
    let count = 0;

    // Loop Piksel & Konversi RGB ke HSV (Filter Background Putih/Terang)
    for (let i = 0; i < data.length; i += 4) {
        let r = data[i], g = data[i+1], b = data[i+2];

        // Filter Sederhana: Abaikan piksel putih (background)
        if (r > 240 && g > 240 && b > 240) continue;

        let [h, s, v] = rgbToHsv(r, g, b);
        totalH += h;
        totalS += s;
        totalV += v;
        count++;
    }

    if (count === 0) {
        alert("Objek buah tidak terdeteksi. Pastikan buah memiliki kontras yang jelas dengan latar belakang (tidak putih).");
        resetApp();
        return;
    }

    // Rata-rata Fitur
    let avgH = totalH / count;
    let avgS = totalS / count;
    let avgV = totalV / count;

    // Update UI Debug
    document.getElementById('val-hue').innerText = avgH.toFixed(3);
    document.getElementById('val-sat').innerText = avgS.toFixed(3);

    // Klasifikasi KNN
    const dataset = currentFruit === 'pisang' ? dataPisang : dataAnggur;
    const result = runKNN([avgH, avgS, avgV], dataset);

    displayResult(result);
}

// Konversi RGB (0-255) ke HSV (0-1)
function rgbToHsv(r, g, b) {
    r /= 255, g /= 255, b /= 255;
    let max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s, v = max;
    let d = max - min;
    s = max === 0 ? 0 : d / max;
    if (max === min) h = 0;
    else {
        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
        }
        h /= 6;
    }
    return [h, s, v];
}

function runKNN(inputFeats, dataset) {
    let distances = dataset.map(item => {
        let sum = 0;
        // Bobot Hue (fitur warna) dua kali lipat karena sangat penting untuk kematangan
        sum += Math.pow((inputFeats[0] - item.f[0]) * 2, 2); 
        sum += Math.pow(inputFeats[1] - item.f[1], 2);
        sum += Math.pow(inputFeats[2] - item.f[2], 2);
        return { 
            label: item.l, 
            dist: Math.sqrt(sum),
            note: item.note
        };
    });

    distances.sort((a, b) => a.dist - b.dist);
    const neighbors = distances.slice(0, K_NEIGHBORS);

    let votes = {};
    neighbors.forEach(n => {
        // Ambil hanya kategori umum (Matang, Mentah, Busuk) untuk voting
        let generalLabel = n.label.split(' ')[0]; 
        votes[generalLabel] = (votes[generalLabel] || 0) + 1;
    });

    let maxVotes = 0;
    let winner = "";
    for (let label in votes) {
        if (votes[label] > maxVotes) {
            maxVotes = votes[label];
            winner = label;
        }
    }

    // Hitung Akurasi/Confidence
    let accuracy = Math.round((maxVotes / K_NEIGHBORS) * 100);
    
    // Cari label penuh (misal: "Matang Hijau") dari tetangga terdekat
    let fullWinnerLabel = winner;
    let winnerNote = 'Tidak Terklasifikasi';
    
    if (winner) {
        // Cari tetangga terdekat yang memiliki label pemenang untuk mengambil NOTE-nya
        const closestWinner = neighbors.find(n => n.label.startsWith(winner));
        if (closestWinner) {
            fullWinnerLabel = closestWinner.label;
            winnerNote = closestWinner.note;
        }
    }

    return { label: winner, fullLabel: fullWinnerLabel, accuracy: accuracy, note: winnerNote };
}

/* =========================================
   6. DISPLAY HASIL
   ========================================= */

function displayResult(result) {
    resultBox.style.display = 'block';
    const title = document.getElementById('result-title');
    const accBar = document.getElementById('accuracy-bar');
    const accText = document.getElementById('accuracy-text');
    
    // Gunakan fullLabel untuk tampilan yang lebih spesifik
    title.innerText = `${result.label} (${result.note})`;
    
    // Styling warna teks berdasarkan hasil
    title.className = ''; 
    if(result.label.includes('Matang')) title.classList.add('status-matang');
    else if(result.label.includes('Mentah')) title.classList.add('status-mentah');
    else title.classList.add('status-busuk');

    // Tampilkan Bar Akurasi
    accText.innerText = `Tingkat Keyakinan AI: ${result.accuracy}%`;

    // Reset dan Animasi Bar Akurasi
    accBar.style.width = `0%`; 
    setTimeout(() => {
        accBar.style.width = `${result.accuracy}%`;
    }, 50); 
}