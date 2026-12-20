require('dotenv').config();
const mongoose = require('mongoose');

mongoose.connect(process.env.MONGO_URI).then(async () => {
    const db = mongoose.connection;
    const result = await db.collection('allocationtrades').deleteMany({ mob_num: { $ne: '9819712111' } });
    console.log('Cleaned up incorrect allocations. Deleted:', result.deletedCount);
    
    // Decrease the allocated_qty of the trade by 24 (since 3 users with 8 qty were deleted)
    const Trade = require('./models/Trade');
    const trade = await Trade.findById('6a66fcf681c52813b041583f');
    if (trade) {
        trade.allocated_qty = trade.allocated_qty - 24;
        await trade.save();
        console.log('Updated Master Trade allocated_qty to:', trade.allocated_qty);
    }
    
    process.exit(0);
}).catch(console.error);
