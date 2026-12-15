import {Router} from 'express';
import xss from 'xss';
import { getAllReports, reportFiltersCheck } from '../data/reports.js';
import { REPORT_CATEGORIES } from '../helpers.js';

const router = Router();

const FIELDS = [
    'keyword',
    'category',
    'type',
    'dateFrom',
    'dateTo',
    'latitude',
    'longitude',
    'distance',
    'includeClosed'
];

const TYPE_OPTIONS = [
    {value: '', label: 'Both'},
    {value: 'lost', label: 'Lost'},
    {value: 'found', label: 'Found'}
];

const DISTANCE_OPTIONS = [
    {value: '', label: 'Any distance'},
    {value: '0.5', label: '0.5 miles'},
    {value: '1', label: '1 mile'},
    {value: '2', label: '2 miles'},
    {value: '5', label: '5 miles'},
    {value: '10', label: '10 miles'},
    {value: '25', label: '25 miles'}
];

const todayString = () => {
    const d = new Date();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${month}-${day}`;
};

const buildForm = (form) => ({
    ...form,
    categoryOptions: REPORT_CATEGORIES.map((c) => ({value: c, label: c, selected: c === form.category})),
    typeOptions: TYPE_OPTIONS.map((o) => ({...o, selected: o.value === (form.type || '')})),
    distanceOptions: DISTANCE_OPTIONS.map((o) => ({...o, selected: o.value === (form.distance || '')}))
});

router.get('/', async (req, res) => {
    const form = {};
    const errors = [];

    for(const field of FIELDS) {
        const value = req.query[field];
        if(Array.isArray(value)){
            errors.push(`${field} can only be given once`);
            continue;
        }
        if(value !== undefined){
            form[field] = xss(String(value)).trim();
        }
    }

    let results = [];
    if(errors.length === 0){
        try{
            reportFiltersCheck(form);
            results = await getAllReports(form);
        } catch (e){
            if (typeof e === 'string'){
                errors.push(e);
            } else {
                return res.status(500).render('error', {
                    title: 'Server Error', 
                    error: 'Internal Server Error'
                });
            }
        }
    }

    try {
        const count = results.length;
        return res.status(errors.length > 0 ? 400 : 200).render('search', {
            title: 'Search Reports',
            form: buildForm(form),
            includeClosed: form.includeClosed === 'true',
            maxDate: todayString(),
            hasErrors: errors.length > 0,
            errors: errors,
            results: results,
            countLabel: `${count} report${count === 1 ? '' : 's'} found`
        });
    } catch (e) {
        return res.status(500).render('error', {
            title: 'Server Error',
            error: 'Internal Server Error'
        });
    }
});

export default router;