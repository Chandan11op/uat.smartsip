const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getAboutMedia, uploadAboutMedia, deleteAboutMedia } = require('../controllers/aboutMediaController');
const { authMiddleware, isAdmin } = require('../middleware/authMiddleware');

const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        cb(null, `about-video-${Date.now()}${path.extname(file.originalname)}`);
    }
});

const fileFilter = (req, file, cb) => {
    if (file.mimetype.startsWith('video/')) {
        cb(null, true);
    } else {
        cb(new Error('Only video files are allowed!'), false);
    }
};

const upload = multer({ storage: storage, fileFilter: fileFilter });

router.get('/', getAboutMedia);
router.post('/', authMiddleware, isAdmin, upload.single('video'), uploadAboutMedia);
router.delete('/', authMiddleware, isAdmin, deleteAboutMedia);

module.exports = router;
