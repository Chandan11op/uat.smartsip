const AboutMedia = require('../models/AboutMedia');
const fs = require('fs');
const path = require('path');

// @route   GET /api/about-media
// @desc    Get the about video
// @access  Public
const getAboutMedia = async (req, res) => {
    try {
        let media = await AboutMedia.findOne();
        res.status(200).json(media || { videoPath: '' });
    } catch (error) {
        res.status(500).json({ message: 'Error fetching about media', error: error.message });
    }
};

// @route   POST /api/about-media
// @desc    Upload or replace the about video
// @access  Private/Admin
const uploadAboutMedia = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'No video file provided' });
        }

        let media = await AboutMedia.findOne();
        
        // Delete old video file if it exists
        if (media && media.videoPath) {
            const oldPath = path.join(__dirname, '..', media.videoPath);
            if (fs.existsSync(oldPath)) {
                fs.unlinkSync(oldPath);
            }
        }

        const videoPath = `/uploads/${req.file.filename}`;
        
        if (!media) {
            media = new AboutMedia({ videoPath, originalName: req.file.originalname });
        } else {
            media.videoPath = videoPath;
            media.originalName = req.file.originalname;
        }
        
        await media.save();
        res.status(200).json(media);
    } catch (error) {
        res.status(500).json({ message: 'Error uploading video', error: error.message });
    }
};

// @route   DELETE /api/about-media
// @desc    Delete the about video
// @access  Private/Admin
const deleteAboutMedia = async (req, res) => {
    try {
        let media = await AboutMedia.findOne();
        if (media && media.videoPath) {
            const oldPath = path.join(__dirname, '..', media.videoPath);
            if (fs.existsSync(oldPath)) {
                fs.unlinkSync(oldPath);
            }
            media.videoPath = '';
            media.originalName = '';
            await media.save();
        }
        res.status(200).json({ message: 'Video deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Error deleting video', error: error.message });
    }
};

module.exports = {
    getAboutMedia,
    uploadAboutMedia,
    deleteAboutMedia
};
