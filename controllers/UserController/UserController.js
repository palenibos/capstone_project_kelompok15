const { User } = require("../../models"); // Ini untuk mengimpor model user dari folder models

class UserController { //syntax class untuk membuat class UserController API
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
