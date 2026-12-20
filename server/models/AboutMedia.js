const mongoose = require('mongoose');

const aboutMediaSchema = new mongoose.Schema({
    videoPath: { type: String, default: '' },
    originalName: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('AboutMedia', aboutMediaSchema);
