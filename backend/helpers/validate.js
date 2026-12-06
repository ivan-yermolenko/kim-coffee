const validateRequest = (req, res, next) => {
    const { amount, name } = req.body;
    const { id } = req.params;

    if (id !== undefined) {
        const idLength = 24;
        if (typeof id !== 'string' || id.length !== idLength) {
            return res.status(400).json({ message: `Id is required and must be a string with length ${idLength} symbols` });
        }
    }

    if (typeof name !== 'string' || name.trim().length === 0) {
        return res.status(400).json({ message: 'Name is required and must be a non-empty string' });
    }

    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
        return res.status(400).json({ message: 'Amount is required and must be a non-negative number' });
    }

    next();
};

module.exports = validateRequest;
