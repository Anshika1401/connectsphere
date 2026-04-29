const { Company, User } = require('../models')

class CompanyRepository {
    async createCompany(data) {
        try {
            return await Company.create(data)
        } catch (err) {
            throw new Error(`Create company failed: ${err.message}`)
        }
    }

    async getCompanyById(companyId) {
        try {
            return await Company.findOne({
                where: { company_id: companyId },
                include: [{ model: User, through: { attributes: [] }, as: 'admins' }]
            })
        } catch (err) {
            throw new Error(`Get company failed: ${err.message}`)
        }
    }

    async getAllCompanies() {
        try {
            return await Company.findAll({
                order: [['created_at', 'DESC']]
            })
        } catch (err) {
            throw new Error(`Get all companies failed: ${err.message}`)
        }
    }

    async updateCompany(companyId, data) {
        try {
            await Company.update(data, { where: { company_id: companyId } })
            return await this.getCompanyById(companyId)
        } catch (err) {
            throw new Error(`Update company failed: ${err.message}`)
        }
    }

    async deleteCompany(companyId) {
        try {
            return await Company.destroy({ where: { company_id: companyId } })
        } catch (err) {
            throw new Error(`Delete company failed: ${err.message}`)
        }
    }

    async addAdminToCompany(companyId, userId) {
        try {
            const company = await Company.findByPk(companyId)
            if (!company) throw new Error('Company not found')
            await company.addAdmins(userId)
            return await this.getCompanyById(companyId)
        } catch (err) {
            throw new Error(`Add admin to company failed: ${err.message}`)
        }
    }

    async removeAdminFromCompany(companyId, userId) {
        try {
            const company = await Company.findByPk(companyId)
            if (!company) throw new Error('Company not found')
            await company.removeAdmins(userId)
            return await this.getCompanyById(companyId)
        } catch (err) {
            throw new Error(`Remove admin from company failed: ${err.message}`)
        }
    }

    async updateCompanyLogo(companyId, logoUrl) {
        try {
            await Company.update({ logo_url: logoUrl }, { where: { company_id: companyId } })
            return await this.getCompanyById(companyId)
        } catch (err) {
            throw new Error(`Update logo failed: ${err.message}`)
        }
    }

    async updateCompanyBanner(companyId, bannerUrl) {
        try {
            await Company.update({ background_url: bannerUrl }, { where: { company_id: companyId } })
            return await this.getCompanyById(companyId)
        } catch (err) {
            throw new Error(`Update banner failed: ${err.message}`)
        }
    }
}

module.exports = new CompanyRepository()