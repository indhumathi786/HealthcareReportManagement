const S3_BUCKET = AWS_CONFIG_DATA.S3_BUCKET; 
const REGION = AWS_CONFIG_DATA.REGION; 
const ACCESS_KEY_ID = AWS_CONFIG_DATA.ACCESS_KEY_ID;
const SECRET_ACCESS_KEY = AWS_CONFIG_DATA.SECRET_ACCESS_KEY;

// 1. Initialize AWS SDK Configuration
AWS.config.update({
    accessKeyId: ACCESS_KEY_ID, 
    secretAccessKey: SECRET_ACCESS_KEY, 
    region: REGION
});

// Create an S3 instance
const s3 = new AWS.S3({
    apiVersion: '2006-03-01',
    params: { Bucket: S3_BUCKET }
});

// --- Helper function for displaying messages ---
function displayMessage(elementId, type, content) {
    const statusMessage = document.getElementById(elementId);
    statusMessage.textContent = content;
    statusMessage.className = `message ${type}`;
    statusMessage.style.display = 'block';
}

// --- UPLOAD FUNCTION (Slightly modified to use new element IDs) ---
function uploadReport() {
    const patientId = document.getElementById('uploadPatientId').value.trim();
    const fileInput = document.getElementById('reportFile');
    
    document.getElementById('uploadStatusMessage').style.display = 'none';

    if (!patientId || fileInput.files.length === 0) {
        displayMessage('uploadStatusMessage', 'error', '❌ Please enter a Patient ID and select a file.');
        return;
    }

    const file = fileInput.files[0];
    const now = new Date().getTime();
    const sanitizedFileName = file.name.replace(/[^a-zA-Z0-9.\-]/g, '_'); 
    // Use timestamp in key to allow retrieval of the "latest" file later
    const s3Key = `reports/${patientId}/${now}-${sanitizedFileName}`; 

    displayMessage('uploadStatusMessage', 'message', `⏳ Uploading file: ${file.name}...`);

    const params = {
        Key: s3Key, 
        ContentType: file.type,
        Body: file,
        ACL: 'private'
    };

    s3.upload(params, function(err, data) {
        if (err) {
            console.error("Upload Error:", err);
            displayMessage('uploadStatusMessage', 'error', `❌ Upload Failed: ${err.message}`);
        } else {
            console.log("Upload Success Data:", data);
            displayMessage('uploadStatusMessage', 'success', `✅ Success! Report for **${patientId}** uploaded to: ${data.Key}`);
            document.getElementById('uploadPatientId').value = '';
            fileInput.value = '';
        }
    });
}

// --- NEW RETRIEVAL FUNCTION ---
function retrieveReport() {
    const patientId = document.getElementById('retrievePatientId').value.trim();
    const statusMsgId = 'retrieveStatusMessage';
    const downloadArea = document.getElementById('downloadArea');
    downloadArea.innerHTML = '';
    
    document.getElementById(statusMsgId).style.display = 'none';

    if (!patientId) {
        displayMessage(statusMsgId, 'error', '❌ Please enter a Patient ID for retrieval.');
        return;
    }

    const prefix = `reports/${patientId}/`;
    
    displayMessage(statusMsgId, 'message', `🔎 Searching for reports for ID: **${patientId}**...`);

    // 1. List all objects in the patient's folder
    s3.listObjectsV2({ Prefix: prefix }, function(err, data) {
        if (err) {
            console.error("List Error:", err);
            displayMessage(statusMsgId, 'error', `❌ Retrieval Error: ${err.message}`);
            return;
        }

        if (data.Contents.length === 0 || (data.Contents.length === 1 && data.Contents[0].Size === 0)) {
            // Check for empty folder or just the folder marker object
            displayMessage(statusMsgId, 'error', `❌ No reports found for Patient ID: **${patientId}**`);
            return;
        }
        
        // 2. Find the latest report (by LastModified timestamp)
        let latestObject = data.Contents[0];
        data.Contents.forEach(obj => {
            if (obj.LastModified > latestObject.LastModified && obj.Size > 0) {
                latestObject = obj;
            }
        });

        const latestReportKey = latestObject.Key;
        
        // 3. Generate a temporary, secure pre-signed URL (valid for 5 minutes)
        const downloadParams = {
            Key: latestReportKey,
            Expires: 300 // URL expires in 300 seconds (5 minutes)
        };

        const downloadURL = s3.getSignedUrl('getObject', downloadParams);
        
        // 4. Display the Download Link
        displayMessage(statusMsgId, 'success', `✅ Latest report found! Ready for download.`);
        
        // Extract a clean filename for display
        const filename = latestReportKey.substring(latestReportKey.lastIndexOf('/') + 1);

        downloadArea.innerHTML = `
            <div class="download-link">
                Latest Report: <br>
                <a href="${downloadURL}" target="_blank" download="${filename}">
                    Download: **${filename}**
                </a>
            </div>
        `;
    });
}