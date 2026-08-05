const { User } = require("../../models");
const { comparePassword, hashPassword } = require("../../helpers/bcrypt");
const { signToken } = require("../../helpers/jwt");

class UserController { //syntax class untuk membuat class UserController API
  static async login(req, res, next){
    try{
      
      const {email, password} = req.body //Object distracted yang digunakan untuk mengambil data dari query parameter pada request
      
      if(!email) {
        return res
        .status(400)
        .json({message: "email cannot be empty"})
      }
  
      if(!password) {
        return res
        .status(400)
        .json({message: "password cannot be empty"})
      }
      
      let loginInfo = await User.findOne({
        where: {
          email
        }
      });

      if(!loginInfo || !comparePassword(password, loginInfo.password)) {
        return res.status(401)
        .json({message: "Invalid email or password"})
      }
        
      res.status(200).json({
        access_token: signToken({id: loginInfo})
      });

    }catch (error) {
      res.status(500).json({error: "Internal Server Error"})
      
    }
  }
  static async addUser(req, res) {
    try { //try catch untutk menangani error yang mungkin terjadi saat mengambil data user dari database

      const { username, email, password, phonenumber, address} = 
      req.body; //Object distracted yang digunakan untuk mengambil data dari query parameter pada request 

      const registerinfo = await User.create({ //asycn await untuk memberi tahu ke sequelize 
        username,
        email,
        password,
        phonenumber,
        address,
      }); // Dan berikut ini di atas adalah untuk membuat data yang di perlukan untuk User.create() yang digunakan untuk membuat data baru pada tabel user di database

      res.status(200).json({ // Ini ada responds dari permintaan res/req kita (Karena di setiap RestfullAPI itu ada responds dan request) yang di kirimkan ke client. Dan res.status(200) untuk add user yang barusan sudah berhasil dan ada lampiran balasan dari respond yaitu berbentuk data JSON isinya adalah dibawah ini
        id: registerinfo.id,
        email: registerinfo.email,
        
      });
    } catch (error) {

      console.error(error); //console.error untuk menampilkan error yang terjadi pada server di console log
      res.status(500).json({ error: "Internal Server Error" }); //kode status http 500 yang menandakan bahwa terjadi kesalahan pada server saat memproses permintaan. Dan di dalam json nya ada error yang berisi "Internal Server Error" yang menandakan bahwa terjadi kesalahan pada server saat memproses permintaan.

    }
  }
}
  module.exports = UserController;