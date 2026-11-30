import { Router } from 'express';
const router = Router();

router.route('/').get(async (req, res) => {
    let isAuthenticated = false;
    if (req.session.user) {
        isAuthenticated = true;
    }

    res.render('home', {
        title: "FindIt",
        isAuthenticated: isAuthenticated
    });
});

export default router;
